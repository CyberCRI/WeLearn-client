import { defineStore } from 'pinia';
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { Document, ChatMessage, ChatProcessingMetadata } from '@/types';
import { baseGetAxios, deleteChatThread, fetchStream, getChatThreadDocs } from '@/utils/fetch';
import { getQueryParamValue } from '@/utils/urlsUtils';
import {
  getFromStorage,
  saveToStorage,
  clearFromStorage,
  getFromSessionStorage,
  saveToSessionStorage,
  clearFromSessionStorage
} from '@/utils/storage';
import { extractProcessingMetadata } from '@/utils/chatProcessing';
import { citedSources } from '@/utils/citations';
import i18n from '@/localisation/i18n';
import { useFiltersStore } from '@/stores/filters';
import { track } from '@/utils/analytics';
import { useGuestQuotaStore } from '@/stores/guestQuota';
import { useAuthStore } from '@/stores/auth';
import { useChatHistoryStore } from '@/stores/chatHistory';
import { isThreadNotFound } from '@/utils/apiErrors';
import type { ApiResponse } from '@/types/api';

// CHAT STATUSES
export const CHAT_STATUS = {
  ERROR: 'ERROR',
  EMPTY: 'EMPTY',
  // a chat opened again (history panel, reload, login): its history is on its way
  LOADING_THREAD: 'LOADING_THREAD',
  REFORMULATED: 'REFORMULATED',
  REFORMULATING: 'REFORMULATING',
  SEARCHING: 'SEARCHING',
  SEARCHED: 'SEARCHED',
  NO_RESULTS: 'NO_RESULTS',
  FORMULATING_ANSWER: 'FORMULATING_ANSWER',
  FORMULATED_ANSWER: 'FORMULATED_ANSWER',
  DONE: 'DONE'
};

type CHAT_STATUSES_TYPE = keyof typeof CHAT_STATUS;

// every other status means an answer is on its way (SEARCHED and FORMULATED_ANSWER included).
// a chat being loaded is settled: a question asked meanwhile replaces it
const SETTLED_STATUSES = [
  CHAT_STATUS.EMPTY,
  CHAT_STATUS.LOADING_THREAD,
  CHAT_STATUS.DONE,
  CHAT_STATUS.ERROR,
  CHAT_STATUS.NO_RESULTS
];

// the sources of the last answer, kept for this tab only with the thread they belong to, so a
// reload shows them without asking the api again
const SOURCES_KEY = 'chatSources';

// the chats opened again in this tab keep their sources in memory, so going back to one does not
// ask the api again; only the last few, as a tab may open many
const MAX_REMEMBERED_SOURCES = 10;

const readStoredSources = (threadId: string | null): Document[] => {
  const stored = getFromSessionStorage(SOURCES_KEY);
  return threadId && stored?.threadId === threadId && Array.isArray(stored.docs) ? stored.docs : [];
};

export const useChatStore = defineStore('chat', () => {
  const questionNumbers: Ref<number[] | undefined> = ref(undefined);
  const chatInput: Ref<string> = ref('');
  const hasChatAnswerError: Ref<boolean> = ref(false);
  // the conversation itself stays in memory: after a reload it comes back from the api through
  // the stored thread id
  const chatMessagesList: Ref<ChatMessage[]> = ref([]);
  const questionQueues: Ref<string[] | null> = ref(getFromStorage('questionQueues'));
  const storedThreadId: Ref<string | null> = ref(localStorage.getItem('chatThreadId'));
  const sourcesList: Ref<Document[] | []> = ref(readStoredSources(storedThreadId.value));
  const reformulatedQuery: Ref<string | null> = ref(null);
  // the server id of the last answer, for the clicks on its sources (metrics store)
  const lastMessageId: Ref<string | null> = ref(null);
  // the sources of a chat opened again, asked after its history is shown
  const isLoadingSources: Ref<boolean> = ref(false);
  // every document this conversation found, by url: the citation chips of earlier answers keep
  // their details when a later search returns other documents. in memory only, like the chat.
  // ponytail: after a reload only the last search comes back (the api keeps no other), so a chip
  // of an older search shows its url alone
  const sourcesByUrl: Ref<Record<string, Document>> = ref({});
  watch(
    sourcesList,
    (docs) => {
      for (const doc of docs) {
        const url = doc?.payload?.document_url;
        if (url) sourcesByUrl.value[url] = doc;
      }
    },
    { immediate: true, flush: 'sync' }
  );
  // the documents the last answer cites, with its numbers: what the sources panel lists
  const lastAnswerSources = computed(() => {
    const last = chatMessagesList.value.at(-1);
    return last?.role === 'assistant' ? citedSources(last.content || '', sourcesByUrl.value) : [];
  });
  // the source a citation chip asks the sources panel to show; a new object each time, so the
  // same source can be shown again
  const focusedSource: Ref<{ url: string } | null> = ref(null);
  const focusSource = (url: string) => {
    focusedSource.value = { url };
  };

  const isChatEmpty: ComputedRef<Boolean> = computed(() => chatMessagesList.value.length === 0);
  const chatStatus: Ref<(typeof CHAT_STATUS)[CHAT_STATUSES_TYPE]> = ref(CHAT_STATUS.EMPTY);
  const processingMetadata: Ref<ChatProcessingMetadata | null> = ref(null);
  const isAnswering: ComputedRef<boolean> = computed(
    () => !SETTLED_STATUSES.includes(chatStatus.value)
  );

  // bumped by every send, every reset and every thread opened: an answer or a history from an older generation
  // must not write into the current conversation
  let generation = 0;
  let streamController: AbortController | null = null;
  // thread id → its sources, the last used last
  const rememberedSources = new Map<string, Document[]>();

  function rememberSources(threadId: string, docs: Document[]) {
    rememberedSources.delete(threadId);
    rememberedSources.set(threadId, docs);
    if (rememberedSources.size > MAX_REMEMBERED_SOURCES) {
      rememberedSources.delete(rememberedSources.keys().next().value!);
    }
  }

  const processingStatusLabel: ComputedRef<string> = computed(() => {
    const metadata = processingMetadata.value;

    const stepTranslationMap: Record<string, string> = {
      fetching_resources: 'chatProcessingSteps.fetching_resources',
      analyzing_resources: 'chatProcessingSteps.analyzing_resources',
      generating_answer: 'chatProcessingSteps.generating_answer'
    };

    if (metadata?.step && stepTranslationMap[metadata.step]) {
      return i18n.global.t(stepTranslationMap[metadata.step]);
    }

    return i18n.global.t('sourcesList.formulatingAnswer');
  });

  const clearProcessingMetadata = () => {
    processingMetadata.value = null;
  };

  const setProcessingMetadata = (metadata: ChatProcessingMetadata) => {
    processingMetadata.value = metadata;

    if (
      metadata.step &&
      ['fetching_resources', 'analyzing_resources'].includes(metadata.step) &&
      !sourcesList.value.length
    ) {
      chatStatus.value = CHAT_STATUS.SEARCHING;
      return;
    }

    chatStatus.value = CHAT_STATUS.FORMULATING_ANSWER;
  };

  // the sources of the thread's last search: this tab's copy when it has one (a reload, a chat
  // opened before), else the api's. a failure only loses the sources, the conversation stays
  async function retrieveThreadDocs(threadId: string): Promise<Document[]> {
    if (sourcesList.value.length) {
      return sourcesList.value;
    }
    const remembered = rememberedSources.get(threadId);
    if (remembered) {
      return remembered;
    }
    try {
      const { docs } = await getChatThreadDocs(threadId);
      return docs as Document[];
    } catch (error) {
      console.error(error);
      return [];
    }
  }

  // loads a thread's history into the chat, then its sources. a reset, a new question or another
  // thread opened meanwhile starts a new generation, and what arrives late is then dropped
  const loadHistory = async (threadId: string) => {
    const startedGeneration = generation;
    // a chat still on screen (the page opened again in the same visit) is refreshed quietly
    if (isChatEmpty.value) {
      chatStatus.value = CHAT_STATUS.LOADING_THREAD;
    }
    // nothing came: the empty chat is shown again
    const stopLoading = () => {
      if (chatStatus.value === CHAT_STATUS.LOADING_THREAD) {
        chatStatus.value = CHAT_STATUS.EMPTY;
      }
    };

    try {
      // each answer comes with its count of removed citations, shown under it
      const chatThread = await baseGetAxios<ApiResponse<'/qna/chat/history'>>(
        `/qna/chat/history?thread_id=${encodeURIComponent(threadId)}`
      );
      if (startedGeneration !== generation) {
        return;
      }
      if (!Array.isArray(chatThread)) {
        stopLoading();
        return;
      }

      chatMessagesList.value = chatThread;
      // a thread with no message had no search
      if (!chatThread.length) {
        stopLoading();
        return;
      }

      // the conversation can be read and continued at once, its sources follow
      chatStatus.value = CHAT_STATUS.DONE;
      isLoadingSources.value = true;
      const sources = await retrieveThreadDocs(threadId);
      // a newer action already stopped the loading
      if (startedGeneration !== generation) {
        return;
      }
      isLoadingSources.value = false;
      sourcesList.value = sources;
      saveSources();
    } catch (error) {
      if (startedGeneration !== generation) {
        return;
      }
      if (isThreadNotFound(error)) {
        // the conversation can't be continued, so a follow-up would be answered without it
        startNewChat();
        return;
      }
      // the thread stays stored: a follow-up still continues it, and a reload tries again
      console.error(error);
      stopLoading();
    }
  };

  const initializeChat = async () => {
    // an answer still streaming (the user left the page and came back) is newer than the history
    if (!storedThreadId.value || isAnswering.value) {
      return;
    }
    await loadHistory(storedThreadId.value);
  };

  const shouldFetchNewDocuments: Ref<boolean> = ref(true);
  const subjectHasChanged: Ref<boolean> = ref(true);

  const storedSubject: Ref<string | undefined> = ref(getFromStorage('chatSubject') || undefined);

  const clearSubject = (): void => {
    storedSubject.value = undefined;
    clearFromStorage('chatSubject');
  };

  const selectSubject = (subject: string) => {
    subjectHasChanged.value = true;
    if (subject === storedSubject.value) {
      clearSubject();
      return;
    }

    storedSubject.value = subject;
    saveToStorage('chatSubject', subject);
  };
  const shouldDisplaySubjects = computed(() => i18n.global.locale.value == 'en');
  const shouldDisplayScore: ComputedRef<Boolean> = computed(
    () => getQueryParamValue('score') === 'true'
  );

  function addToMessageList(message: ChatMessage): void {
    if (!message.content.length) {
      return;
    }

    chatMessagesList.value.push(message);
  }

  // the question the API refused: it was never asked
  function dropLastUserMessage(content: string): void {
    const last = chatMessagesList.value.at(-1);
    if (last?.role !== 'user' || last.content !== content) return;
    chatMessagesList.value.pop();
  }

  const setReformulatedQuery = (query: string): void => {
    reformulatedQuery.value = query;
  };

  function clearInput(): void {
    chatInput.value = '';
  }

  // the thread id may come after the sources in the stream: saved again once it is known
  function saveSources() {
    if (storedThreadId.value && sourcesList.value.length) {
      rememberSources(storedThreadId.value, sourcesList.value);
      saveToSessionStorage(SOURCES_KEY, {
        threadId: storedThreadId.value,
        docs: sourcesList.value
      });
    } else {
      clearFromSessionStorage(SOURCES_KEY);
    }
  }

  function storeThreadId(threadId: string) {
    if (threadId !== storedThreadId.value) {
      localStorage.setItem('chatThreadId', threadId);
      storedThreadId.value = threadId;
      saveSources();
    }
  }

  function forgetThread() {
    storedThreadId.value = null;
    lastMessageId.value = null;
    clearFromStorage('chatThreadId');
  }

  // resolves false when the answer was dropped because a reset started a new generation
  async function getAgentAnswer(
    userMsg: string,
    answerGeneration: number,
    signal: AbortSignal
  ): Promise<boolean> {
    const isStale = () => answerGeneration !== generation;
    clearProcessingMetadata();

    const { sdgFilters, sourcesFilters: selectedCorpus } = useFiltersStore();
    const openStream = () =>
      fetchStream(
        '/qna/chat/agent_stream',
        {
          bodyContent: JSON.stringify({
            query: userMsg,
            ...(storedThreadId.value && { thread_id: storedThreadId.value }),
            corpora: selectedCorpus,
            sdg_filter: sdgFilters
          })
        },
        { signal }
      );

    let stream: Awaited<ReturnType<typeof fetchStream>>;
    try {
      stream = await openStream();
    } catch (error) {
      if (!isThreadNotFound(error) || isStale()) {
        throw error;
      }
      // the stored thread can't be continued: ask again on a new one
      forgetThread();
      stream = await openStream();
    }
    if (isStale()) {
      return false;
    }
    if (!stream) {
      throw new Error('Unable to create stream reader');
    }
    const reader = stream.getReader();
    const decoder = new TextDecoder();

    const assistantMessage: ChatMessage = { role: 'assistant', content: '' };
    chatMessagesList.value.push(assistantMessage);
    const assistantMessageIndex = chatMessagesList.value.length - 1;

    let streamBuffer = '';

    const appendToAssistantMessage = (chunk: string) => {
      const currentMessage = chatMessagesList.value[assistantMessageIndex];
      if (!currentMessage) {
        return;
      }

      chatMessagesList.value[assistantMessageIndex] = {
        ...currentMessage,
        content: `${currentMessage.content}${chunk}`
      };
    };

    // an answer that failed or came back empty leaves no blank bubble behind
    const dropEmptyAssistantMessage = () => {
      const currentMessage = chatMessagesList.value[assistantMessageIndex];
      if (currentMessage?.role === 'assistant' && !currentMessage.content.trim()) {
        chatMessagesList.value.splice(assistantMessageIndex, 1);
      }
    };

    const updateAssistantMessage = (change: Partial<ChatMessage>) => {
      const currentMessage = chatMessagesList.value[assistantMessageIndex];
      if (!currentMessage) {
        return;
      }

      chatMessagesList.value[assistantMessageIndex] = { ...currentMessage, ...change };
    };

    const extractContentChunk = (parsed: any): string => {
      if (!parsed || typeof parsed !== 'object') {
        return '';
      }

      const directContent = parsed?.content ?? parsed?.delta ?? parsed?.chunk ?? parsed?.token;
      if (typeof directContent === 'string') {
        return directContent;
      }

      if (typeof parsed?.data === 'string') {
        return parsed.data;
      }

      if (typeof parsed?.data?.content === 'string') {
        return parsed.data.content;
      }

      if (typeof parsed?.delta?.content === 'string') {
        return parsed.delta.content;
      }

      if (typeof parsed?.message?.content === 'string') {
        return parsed.message.content;
      }

      if (typeof parsed?.answer === 'string') {
        return parsed.answer;
      }

      if (Array.isArray(parsed?.choices)) {
        for (const choice of parsed.choices) {
          if (typeof choice?.delta?.content === 'string') {
            return choice.delta.content;
          }
          if (typeof choice?.text === 'string') {
            return choice.text;
          }
        }
      }

      return '';
    };

    const extractDocs = (parsed: any): Document[] | null => {
      if (!parsed || typeof parsed !== 'object') {
        return null;
      }

      if (Array.isArray(parsed?.docs)) {
        return parsed.docs;
      }

      if (Array.isArray(parsed?.data?.docs)) {
        return parsed.data.docs;
      }

      return null;
    };

    const handleStreamPayload = (payload: string) => {
      if (!payload || payload === '[DONE]') {
        return;
      }

      // only a payload that is not json is plain text: an error thrown while handling a parsed
      // payload must fail the answer, not end up as raw json in it
      let parsed: any;
      try {
        parsed = JSON.parse(payload);
      } catch {
        if (!payload.startsWith('event:')) {
          appendToAssistantMessage(payload);
        }
        return;
      }

      const parsedProcessingMetadata = extractProcessingMetadata(parsed);

      if (parsedProcessingMetadata) {
        setProcessingMetadata(parsedProcessingMetadata);
      }

      const contentChunk = extractContentChunk(parsed);

      if (contentChunk) {
        if (processingMetadata.value?.step !== 'generating_answer') {
          setProcessingMetadata({
            status: 'processing',
            step: 'generating_answer'
          });
        }
        chatStatus.value = CHAT_STATUS.FORMULATING_ANSWER;
        appendToAssistantMessage(contentChunk);
      }

      // the last event carries the whole answer when the api rewrote it (citation links added)
      if (typeof parsed?.final_content === 'string') {
        updateAssistantMessage({ content: parsed.final_content });
      }

      // the api took out citations that pointed to no document it found: said under the answer
      if (typeof parsed?.citations_removed === 'number') {
        updateAssistantMessage({ citations_removed: parsed.citations_removed });
      }

      const docs = extractDocs(parsed);
      if (docs) {
        sourcesList.value = docs;
        saveSources();
        if (docs.length > 0) {
          chatStatus.value = CHAT_STATUS.SEARCHED;
        }
      }

      if (typeof parsed?.thread_id === 'string') {
        storeThreadId(parsed.thread_id);
      }

      if (typeof parsed?.message_id === 'string') {
        lastMessageId.value = parsed.message_id;
      }
    };

    const handleStreamEvent = (rawEvent: string) => {
      const event = rawEvent.trim();
      if (!event) {
        return;
      }

      if (!event.includes('\n') && !event.startsWith('data:')) {
        handleStreamPayload(event);
        return;
      }

      const dataLines = event
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim());

      if (!dataLines.length) {
        return;
      }

      for (const payload of dataLines) {
        handleStreamPayload(payload);
      }
    };

    try {
      let isDone = false;
      while (!isDone) {
        const { done: readerDone, value } = await reader.read();
        // the events of a chunk are handled synchronously, so checking after each read is enough
        if (isStale()) {
          return false;
        }
        if (readerDone) {
          isDone = true;
          break;
        }

        streamBuffer += decoder.decode(value, { stream: true });
        const events = streamBuffer.split('\n\n');
        streamBuffer = events.pop() || '';

        for (const event of events) {
          handleStreamEvent(event);
        }
      }

      const remaining = streamBuffer.trim();
      if (remaining) {
        handleStreamEvent(remaining);
      }

      if (!chatMessagesList.value[assistantMessageIndex]?.content.trim()) {
        throw new Error('The answer stream ended without any content');
      }
    } catch (error) {
      // a reset already emptied the chat. a partial answer is kept, as it is still worth reading,
      // and the error shown under it tells the answer is not complete
      if (!isStale()) {
        dropEmptyAssistantMessage();
      }
      throw error;
    }

    clearProcessingMetadata();
    chatStatus.value = CHAT_STATUS.FORMULATED_ANSWER;
    return true;
  }

  // false when the question is refused (empty, an answer streams, the API refuses a guest past
  // their quota), so the input keeps the text. true once accepted, even if the answer then fails
  async function onSendMessage(message: string, isSuggestedQuestion = false): Promise<boolean> {
    // one answer at a time
    if (!message || isAnswering.value) {
      return false;
    }

    // the API counts the question, refuses it past the guest's quota, and gives it back when no
    // answer comes
    const guestQuota = useGuestQuotaStore();

    const previousStatus = chatStatus.value;
    const answerGeneration = ++generation;
    const controller = new AbortController();
    streamController = controller;
    chatStatus.value = CHAT_STATUS.FORMULATING_ANSWER;
    // the error of the previous answer is not about this one, nor the sources being loaded
    hasChatAnswerError.value = false;
    isLoadingSources.value = false;

    const { sdgFilters, sourcesFilters } = useFiltersStore();
    track('Chat Question Sent', {
      queryLength: message.length,
      isFollowUp: !!storedThreadId.value,
      isSuggestedQuestion,
      sdgFilterCount: sdgFilters.length,
      corpusFilterCount: sourcesFilters.length
    });
    const startedAt = Date.now();

    addToMessageList({ role: 'user', content: message });

    let isAnswered: boolean;
    try {
      isAnswered = await getAgentAnswer(message, answerGeneration, controller.signal);
    } catch (error) {
      // aborted by a reset: the conversation it belonged to is gone
      if (answerGeneration !== generation) {
        return true;
      }
      // refused by the API before any answer: as if refused here, the input keeps the text
      if (guestQuota.handleQuotaError(error)) {
        dropLastUserMessage(message);
        clearProcessingMetadata();
        // the chat that was loading was dropped by this question
        chatStatus.value =
          previousStatus === CHAT_STATUS.LOADING_THREAD ? CHAT_STATUS.EMPTY : previousStatus;
        return false;
      }
      clearProcessingMetadata();
      chatStatus.value = CHAT_STATUS.ERROR;
      hasChatAnswerError.value = true;
      console.error(error);
      track('Chat Answer Failed', { durationMs: Date.now() - startedAt });
      return true;
    } finally {
      if (streamController === controller) {
        streamController = null;
      }
      void guestQuota.refresh();
    }

    if (!isAnswered) {
      return true;
    }

    chatStatus.value = CHAT_STATUS.DONE;
    // the api sends the thread id with the answer: a new chat is listed from here on
    if (storedThreadId.value) {
      const firstQuestion = chatMessagesList.value.find(({ role }) => role === 'user');
      useChatHistoryStore().touchThread(storedThreadId.value, firstQuestion?.content ?? message);
    }
    track('Chat Answer Received', {
      durationMs: Date.now() - startedAt,
      sourcesCount: sourcesList.value.length
    });
    return true;
  }

  const getRandomQuestionNumber = () => {
    const a = Math.floor(Math.random() * 10);
    let b;
    do {
      b = Math.floor(Math.random() * 10);
    } while (b === a);
    questionNumbers.value = [a, b];
  };

  // stop the answer in flight, and drop whatever it was about to write
  function stopAnswer() {
    generation++;
    streamController?.abort();
    streamController = null;
    clearProcessingMetadata();
    chatStatus.value = CHAT_STATUS.EMPTY;
    hasChatAnswerError.value = false;
    isLoadingSources.value = false;
  }

  function clearConversation() {
    chatMessagesList.value = [];
    sourcesList.value = [];
    sourcesByUrl.value = {};
    focusedSource.value = null;
    reformulatedQuery.value = null;
    forgetThread();
    clearFromSessionStorage(SOURCES_KEY);
  }

  function startNewChat() {
    stopAnswer();
    clearConversation();
    getRandomQuestionNumber();
    chatInput.value = '';
    shouldFetchNewDocuments.value = true;
    storedSubject.value = undefined;
    clearFromStorage('questionQueues');
    clearFromStorage('chatSubject');
  }

  // the input draft and the subject stay: they are not part of the conversation
  async function openThread(threadId: string) {
    stopAnswer();
    clearConversation();
    storeThreadId(threadId);
    await loadHistory(threadId);
  }

  // "erase the chat": deleted in the api too, or the restore at the next login would bring it back
  async function deleteCurrentChat() {
    // one answer at a time, it is erased once it is there
    if (isAnswering.value) {
      return;
    }
    const threadId = storedThreadId.value;
    // erased on screen first: a question asked while the api deletes starts a new thread,
    // which the reset must not wipe
    startNewChat();
    if (!threadId) {
      return;
    }

    useChatHistoryStore().forgetThread(threadId);
    rememberedSources.delete(threadId);
    try {
      await deleteChatThread(threadId);
    } catch (error) {
      // ponytail: a failed deletion is only logged, the user still gets an empty chat. the thread
      // may then come back with the next restore, and can be erased again
      if (!isThreadNotFound(error)) {
        console.error(error);
      }
    }
  }

  // the user id whose latest chat was already looked up: once per login, so an erased chat or
  // a new empty one stays empty on the next reload
  const RESTORED_FOR_KEY = 'chatRestoredFor';

  // nothing on screen to overwrite: no thread, no message, no answer coming
  const isChatUnused = () => !storedThreadId.value && isChatEmpty.value && !isAnswering.value;

  // brings back the account's latest chat after a login, on any device. a guest who signs up keeps
  // their chat (its thread is stored, so nothing is restored); a guest who logs into another
  // account already lost theirs in user.ts syncUserId, and the new user id restores the account's
  async function restoreLatestThread() {
    // a guest boot (after a logout too) clears it, so the next login restores again
    if (!useAuthStore().isAuthenticated) {
      clearFromStorage(RESTORED_FOR_KEY);
      return;
    }
    const userId = getFromStorage('userId');
    if (getFromStorage(RESTORED_FOR_KEY) === userId) {
      return;
    }
    // the chat in use is this login's chat: nothing to restore
    if (!isChatUnused()) {
      saveToStorage(RESTORED_FOR_KEY, userId);
      return;
    }
    const startedGeneration = generation;

    try {
      const { thread_id: threadId } = await baseGetAxios<ApiResponse<'/qna/chat/threads/latest'>>(
        '/qna/chat/threads/latest'
      );
      // not saved on an error, so the next boot tries again
      saveToStorage(RESTORED_FOR_KEY, userId);
      // the user may have asked something meanwhile
      if (!threadId || startedGeneration !== generation || !isChatUnused()) {
        return;
      }
      await openThread(threadId);
    } catch (error) {
      // a convenience: without it the user just starts on an empty chat
      console.error(error);
    }
  }

  // for the stores that reset every user's data (user.ts): the sources of their chats go too
  function $reset() {
    startNewChat();
    rememberedSources.clear();
  }

  const currentThreadId = computed(() => storedThreadId.value);

  return {
    getRandomQuestionNumber,
    questionNumbers,
    chatStatus,
    isAnswering,
    processingMetadata,
    processingStatusLabel,
    initializeChat,
    chatInput,
    chatMessagesList,
    questionQueues,
    sourcesList,
    sourcesByUrl,
    lastAnswerSources,
    focusedSource,
    focusSource,
    reformulatedQuery,
    lastMessageId,
    isLoadingSources,
    onSendMessage,
    clearInput,
    setReformulatedQuery,
    shouldDisplayScore,
    storedSubject,
    selectSubject,
    clearSubject,
    shouldDisplaySubjects,
    hasChatAnswerError,
    currentThreadId,
    startNewChat,
    openThread,
    restoreLatestThread,
    deleteCurrentChat,
    $reset
  };
});
