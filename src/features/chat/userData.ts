import { useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';

export const clearChatUserData = () => {
  useChatStore().$reset();
  useChatHistoryStore().$reset();
};
