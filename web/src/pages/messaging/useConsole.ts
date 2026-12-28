import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../../api/client";
import type { MessagingConversation, MessagingGroup, MessagingMessage } from "../../types";
import { errorText } from "./error_text";

const INSTANCE_PARAM = "instance";
const PAGE_SIZE = 50;

const chatKey = (chat: MessagingConversation): string => chat.session ?? chat.chat_id;

/** 选中实例 (?instance=) 的会话, 消息, 群组与发送 */
export function useConsole() {
  const [params, setParams] = useSearchParams();
  const selectedId = Number(params.get(INSTANCE_PARAM)) || null;
  const [conversations, setConversations] = useState<MessagingConversation[]>([]);
  const [groups, setGroups] = useState<MessagingGroup[]>([]);
  const [messages, setMessages] = useState<MessagingMessage[]>([]);
  const [activeChat, setActiveChat] = useState<MessagingConversation | null>(null);
  const [sendText, setSendText] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async (id: number) => {
    setActiveChat(null);
    setMessages([]);
    try {
      const [conversationList, groupList] = await Promise.all([
        api.conversations(id),
        api.groups(id),
      ]);
      setConversations(conversationList);
      setGroups(groupList);
    } catch (error: unknown) {
      toast.error(errorText(error, "加载会话失败"));
    }
  }, []);

  useEffect(() => {
    if (selectedId !== null) void load(selectedId);
  }, [selectedId, load]);

  const select = useCallback(
    (id: number | null) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (id === null) next.delete(INSTANCE_PARAM);
          else next.set(INSTANCE_PARAM, String(id));
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const open = useCallback(
    (id: number) => {
      if (id === selectedId) void load(id);
      else select(id);
    },
    [load, select, selectedId],
  );

  const clear = useCallback(() => {
    select(null);
    setConversations([]);
    setGroups([]);
    setMessages([]);
    setActiveChat(null);
  }, [select]);

  const selectConversation = useCallback(
    async (conversation: MessagingConversation) => {
      if (selectedId === null) return;
      setActiveChat(conversation);
      try {
        setMessages(await api.messages(selectedId, chatKey(conversation), PAGE_SIZE));
      } catch (error: unknown) {
        toast.error(errorText(error, "加载消息失败"));
      }
    },
    [selectedId],
  );

  const send = useCallback(async () => {
    if (selectedId === null || activeChat === null || !sendText.trim()) return;
    setSending(true);
    try {
      await api.sendMessage(selectedId, {
        chat_id: chatKey(activeChat),
        chat_type: activeChat.chat_type,
        text: sendText.trim(),
      });
      setSendText("");
      setMessages(await api.messages(selectedId, chatKey(activeChat), PAGE_SIZE));
    } catch (error: unknown) {
      toast.error(errorText(error, "发送失败"));
    } finally {
      setSending(false);
    }
  }, [activeChat, selectedId, sendText]);

  return {
    selectedId,
    conversations,
    groups,
    messages,
    activeChat,
    sendText,
    setSendText,
    sending,
    open,
    clear,
    selectConversation,
    send,
  };
}
