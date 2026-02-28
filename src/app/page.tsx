"use client";

import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Send, Menu, Plus, Bot, Paperclip, User, Loader2, Code2, Share2, Undo2, Mic, Leaf, Github } from "lucide-react";
import { ArtifactViewer } from "@/components/ArtifactViewer";
import { parseArtifact } from "@/utils/parseArtifact";
import { useChat, Message } from "ai/react";
import { useState, useEffect, useRef, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

function ChatApp() {
  const searchParams = useSearchParams();
  const urlSessionId = searchParams.get("session_id");

  const [sessionId, setSessionId] = useState<string | null>(urlSessionId);
  const [currentCode, setCurrentCode] = useState<string>("");
  const [codeHistory, setCodeHistory] = useState<string[]>([]);
  const [liveViewers, setLiveViewers] = useState<number>(1);
  const [isReady, setIsReady] = useState(!urlSessionId);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [sessionsList, setSessionsList] = useState<any[]>([]);

  // Pro Features State
  const [isAgriTechMode, setIsAgriTechMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [cursors, setCursors] = useState<Record<string, { x: number, y: number }>>({});
  const myCursorId = useRef(Math.random().toString(36).substring(7));

  const currentCodeRef = useRef(currentCode);
  useEffect(() => {
    currentCodeRef.current = currentCode;
  }, [currentCode]);

  const { messages, setMessages, input, handleInputChange, handleSubmit, isLoading, append } = useChat({
    body: { isAgriTechMode },
    initialMessages: [
      {
        id: "1",
        role: "assistant",
        content: "Hello! I'm ready to help you with your coding tasks. Reply with a request to build a UI and I'll stream the `react` artifact live!",
      },
    ],
    onFinish: async (message) => {
      // Save session
      await saveSessionToDB([...messages, message], currentCodeRef.current);
      // History stack
      if (currentCodeRef.current && currentCodeRef.current !== codeHistory[codeHistory.length - 1]) {
        setCodeHistory(prev => [...prev, currentCodeRef.current]);
      }
    }
  });

  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Initial Fetch if session exists
  useEffect(() => {
    async function loadSession() {
      if (!urlSessionId) return;
      const { data } = await supabase.from('sessions').select('*').eq('id', urlSessionId).single();
      if (data) {
        if (data.chat_history?.length > 0) setMessages(data.chat_history);
        if (data.last_code_artifact) {
          setCurrentCode(data.last_code_artifact);
          setCodeHistory([data.last_code_artifact]);
        }
      }
      setIsReady(true);
    }
    loadSession();
  }, [urlSessionId, setMessages]);

  // Fetch all sessions for Sidebar
  useEffect(() => {
    async function loadSessionsList() {
      const { data } = await supabase.from('sessions').select('id, created_at, chat_history').order('created_at', { ascending: false });
      if (data) setSessionsList(data);
    }
    loadSessionsList();
  }, []);

  const saveSessionToDB = async (latestMessages: Message[], code: string) => {
    if (!sessionId) {
      const { data } = await supabase.from('sessions').insert({
        chat_history: latestMessages,
        last_code_artifact: code
      }).select('id').single();
      if (data) {
        setSessionId(data.id);
        window.history.replaceState(null, '', `?session_id=${data.id}`);
      }
    } else {
      await supabase.from('sessions').update({
        chat_history: latestMessages,
        last_code_artifact: code
      }).eq('id', sessionId);
    }
  };

  // Supabase Realtime & Presence
  useEffect(() => {
    if (!sessionId) return;

    const channel = supabase.channel(`room:${sessionId}`);

    // Listen to Database updates
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, (payload) => {
      const row = payload.new;
      if (row.last_code_artifact && row.last_code_artifact !== currentCodeRef.current) {
        setCurrentCode(row.last_code_artifact);
      }
      // If someone else updated the chat history, also reflect it
      if (row.chat_history && row.chat_history.length > messagesRef.current.length) {
        setMessages(row.chat_history);
      }
    });

    // Presence tracking
    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      let count = 0;
      for (const id in state) {
        count += state[id].length;
      }
      setLiveViewers(count);
    });

    // Cursor tracking
    channel.on('broadcast', { event: 'cursor-move' }, (payload) => {
      if (payload.payload.id !== myCursorId.current) {
        setCursors(prev => ({
          ...prev,
          [payload.payload.id]: { x: payload.payload.x, y: payload.payload.y }
        }));
      }
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ online_at: new Date().toISOString() });
      }
    });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId, setMessages]);

  useEffect(() => {
    if (!sessionId) return;
    const channel = supabase.channel(`room:${sessionId}`);

    let lastTime = 0;
    const handleMouseMove = (e: MouseEvent) => {
      const now = Date.now();
      if (now - lastTime > 50) {
        channel.send({
          type: 'broadcast',
          event: 'cursor-move',
          payload: { id: myCursorId.current, x: e.clientX, y: e.clientY }
        });
        lastTime = now;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [sessionId]);


  // Parse incoming AI stream artifact
  const lastAssistantMessage = messages.length > 0 ? [...messages].reverse().find(m => m.role === "assistant") : undefined;
  useEffect(() => {
    if (isLoading && lastAssistantMessage) {
      const artifact = parseArtifact(lastAssistantMessage.content);
      if (artifact && artifact.content) {
        setCurrentCode(artifact.content);
      }
    }
  }, [lastAssistantMessage, isLoading]);

  const handleSync = async (code: string) => {
    const newMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: `I've updated the code manually. Here is the new code for context in future responses:\n\n<artifact type='react'>\n${code}\n</artifact>`
    };
    append(newMsg);
    // History
    if (code !== codeHistory[codeHistory.length - 1]) {
      setCodeHistory(prev => [...prev, code]);
    }
    await saveSessionToDB([...messages, newMsg], code);
  };

  const handleUndo = () => {
    if (codeHistory.length > 1) {
      const newHistory = [...codeHistory];
      newHistory.pop(); // Remove current
      const previousCode = newHistory[newHistory.length - 1];
      setCodeHistory(newHistory);
      setCurrentCode(previousCode);
      currentCodeRef.current = previousCode;
    }
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    alert("Session link copied to clipboard!");
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: currentCode })
      });
      const data = await res.json();
      if (data.url) {
        window.open(data.url, '_blank');
      } else {
        alert(data.error || 'Failed to export to GitHub');
      }
    } catch (e: unknown) {
      alert("Error: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setIsExporting(false);
    }
  };

  const toggleMic = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Your browser does not support the Web Speech API. Please try Chrome.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      handleInputChange({ target: { value: input ? `${input} ${transcript}` : transcript } } as any);
    };

    recognition.start();
  };

  if (!isReady) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#141414]">
        <Loader2 size={32} className="animate-spin text-orange-400" />
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-[#141414] text-gray-200 font-sans flex overflow-hidden relative">
      {/* Collaborative Cursors */}
      {Object.entries(cursors).map(([id, pos]) => (
        <motion.div
          key={id}
          className="pointer-events-none absolute z-[100] flex items-center gap-1.5"
          animate={{ x: pos.x, y: pos.y }}
          transition={{ type: "tween", ease: "linear", duration: 0.1 }}
          style={{ left: 0, top: 0, originX: 0, originY: 0 }}
        >
          <svg width="20" height="24" viewBox="0 0 18 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-lg opacity-90">
            <path d="M1 1L6.75 22L9.25 12.5L16.5 9.5L1 1Z" fill="#EA580C" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <div className="bg-orange-600/90 backdrop-blur-sm text-white text-[10px] font-medium px-2 py-0.5 rounded shadow-xl border border-orange-500/50">
            Collab User
          </div>
        </motion.div>
      ))}

      {/* Sidebar */}
      <div className="w-[60px] md:w-[260px] bg-[#1a1a1a] border-r border-[#2d2d2d] flex flex-col hidden md:flex shrink-0 shadow-lg z-20">
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#2d2d2d]">
          <span className="font-semibold text-sm tracking-wide text-gray-300">Saved Artifacts</span>
          <button onClick={() => { window.location.href = '/'; }} className="p-1.5 hover:bg-[#333] transition-colors rounded-md text-gray-400 hover:text-white" title="New Chat">
            <Plus size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
          {sessionsList.map(s => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const firstUserMsg = s.chat_history?.find((m: any) => m.role === 'user')?.content;
            const title = firstUserMsg ? firstUserMsg.substring(0, 24) + "..." : "New Chat";
            return (
              <button
                key={s.id}
                onClick={() => window.location.href = `?session_id=${s.id}`}
                className={`w-full text-left p-2.5 px-3 mb-1 text-sm rounded-lg transition-all border ${s.id === sessionId ? 'bg-orange-600/10 border-orange-500/30 text-orange-400 shadow-sm' : 'border-transparent hover:bg-[#252526] text-gray-400 hover:text-gray-200'}`}
              >
                {title}
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex min-w-0 h-full relative z-10">
        <PanelGroup direction="horizontal">
          {/* Chat Section */}
          <Panel defaultSize={40} minSize={25} className="flex flex-col bg-[#141414]">
            {/* Header */}
            <div className="h-14 border-b border-[#2d2d2d] flex items-center px-4 justify-between shrink-0 bg-[#1a1a1a]/50 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <button className="md:hidden p-1.5 hover:bg-[#333] rounded-md text-gray-400">
                  <Menu size={20} />
                </button>
                <div className="font-medium text-gray-100 flex items-center gap-2 tracking-wide">
                  <div className="w-5 h-5 bg-gradient-to-tr from-orange-600 to-orange-400 rounded-md flex items-center justify-center shadow-lg">
                    <Code2 size={12} className="text-white" />
                  </div>
                  Co-work AI
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsAgriTechMode(!isAgriTechMode)}
                  className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full transition-all border ${isAgriTechMode ? 'bg-green-500/20 text-green-400 border-green-500/30 shadow-[0_0_15px_rgba(34,197,94,0.15)]' : 'bg-[#252526] text-gray-400 border-[#333] hover:text-gray-200'}`}
                  title="Toggle Agri-Tech / Urban Kisan Mode"
                >
                  <Leaf size={14} /> Agri-Tech
                </button>
              </div>
            </div>

            {/* Messaging Area */}
            <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 custom-scrollbar">
              {messages.map((msg) => (
                <div key={msg.id} className="flex gap-4 max-w-3xl mx-auto w-full group">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-md ${msg.role === "assistant" ? "bg-orange-600" : "bg-gray-700"}`}
                  >
                    {msg.role === "assistant" ? (
                      <Bot size={18} className="text-white" />
                    ) : (
                      <User size={18} className="text-white" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2 mt-1">
                    <div className="text-gray-300 leading-relaxed text-[15px] whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  </div>
                </div>
              ))}
              {isLoading && messages[messages.length - 1]?.role !== 'assistant' && (
                <div className="flex gap-4 max-w-3xl mx-auto w-full">
                  <div className="w-8 h-8 rounded-lg bg-orange-600 flex items-center justify-center shrink-0 shadow-md">
                    <Bot size={18} className="text-white" />
                  </div>
                  <div className="flex-1 space-y-2 mt-1 flex items-center">
                    <Loader2 size={16} className="animate-spin text-gray-500" />
                  </div>
                </div>
              )}
            </div>

            {/* Input Box */}
            <div className="p-4 md:p-6 w-full max-w-3xl mx-auto shrink-0 relative bg-gradient-to-t from-[#141414] to-transparent">
              <form onSubmit={handleSubmit} className="bg-[#1a1a1a] border border-[#333] shadow-2xl rounded-2xl p-2.5 flex flex-col focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-500 transition-all">
                <textarea
                  className="w-full bg-transparent border-none focus:outline-none resize-none px-3 py-2 min-h-[60px] text-gray-200 placeholder-gray-600 text-[15px]"
                  placeholder={isAgriTechMode ? "Describe your Agri-Tech UI component..." : "Ask me to build a UI component..."}
                  rows={2}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <div className="flex justify-between items-center px-1 pt-3">
                  <div className="flex gap-1.5">
                    <button type="button" className="p-2 text-gray-500 hover:text-gray-300 rounded-lg hover:bg-[#2d2d2d] transition-colors" title="Attach file">
                      <Paperclip size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={`p-2 rounded-lg transition-colors ${isListening ? 'text-red-400 bg-red-400/10' : 'text-gray-500 hover:text-gray-300 hover:bg-[#2d2d2d]'}`}
                      title="Dictate with voice"
                    >
                      <Mic size={18} className={isListening ? 'animate-pulse' : ''} />
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={!input.trim() || isLoading}
                    className="p-2.5 bg-orange-600 text-white rounded-xl hover:bg-orange-500 transition-colors shadow-[0_0_15px_rgba(234,88,12,0.3)] disabled:opacity-50 disabled:shadow-none"
                  >
                    <Send size={16} />
                  </button>
                </div>
              </form>
              <div className="text-center text-[11px] text-gray-600 mt-4 hidden md:block tracking-wide">
                Co-work Canvas provides a live Tailwind CSS preview.
              </div>
            </div>
          </Panel>

          {/* Draggable Divider */}
          <PanelResizeHandle className="w-[3px] bg-transparent hover:bg-orange-500/50 transition-colors cursor-col-resize active:bg-orange-500 z-10 hidden md:block" />

          {/* Artifact Preview Section */}
          <Panel defaultSize={60} minSize={30} className="flex flex-col bg-[#141414] hidden md:flex">
            <AnimatePresence mode="wait">
              {!currentCode ? (
                <motion.div
                  key="welcome"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.4 }}
                  className="flex-1 m-4 border border-[#2d2d2d] rounded-2xl flex flex-col items-center justify-center bg-[#1a1a1a]/50 backdrop-blur text-center p-8 relative overflow-hidden"
                >
                  {/* Subtle Glassmorphism Glow bg */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-orange-500/5 rounded-full blur-[100px] pointer-events-none"></div>

                  <div className="w-20 h-20 bg-[#252526] rounded-3xl flex items-center justify-center mb-6 shadow-xl border border-[#333] relative">
                    {isLoading ? (
                      <Loader2 size={36} className="animate-spin text-orange-400" />
                    ) : (
                      <Code2 size={36} className="text-gray-500" />
                    )}
                  </div>
                  <h2 className="text-3xl font-bold bg-gradient-to-br from-white to-gray-500 bg-clip-text text-transparent mb-3 tracking-tight">
                    {isLoading ? "Painting the Canvas..." : "The Canvas is Ready"}
                  </h2>
                  <p className="text-gray-500 max-w-sm text-sm leading-relaxed">
                    {isLoading ? "The AI engineer is currently weaving your application logic into reality." : "Submit a prompt on the left to instantly generate a live React artifact."}
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="artifact"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.4, type: "spring", bounce: 0.15 }}
                  className="flex-1 m-4 border border-[#333] rounded-2xl flex flex-col overflow-hidden bg-[#1a1a1a] shadow-2xl"
                >
                  {/* Artifact Header */}
                  <div className="h-12 border-b border-[#333] bg-[#1a1a1a] flex items-center px-4 justify-between shrink-0 relative">
                    <div className="flex items-center gap-3 text-sm text-gray-300">
                      <div className="flex space-x-1.5 opacity-80">
                        <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
                        <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
                        <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
                      </div>
                      <span className="font-mono text-xs text-gray-400 border-l border-[#333] pl-3 flex items-center gap-2">
                        Artifact Preview (react)
                        {isLoading && <Loader2 size={12} className="animate-spin text-orange-500" />}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {codeHistory.length > 1 && (
                        <button
                          onClick={handleUndo}
                          className="flex items-center gap-1.5 text-xs bg-[#252525] hover:bg-[#333] border border-[#333] px-2.5 py-1 rounded transition-colors text-gray-300"
                          title="Undo to previous artifact code"
                        >
                          <Undo2 size={14} /> Undo
                        </button>
                      )}

                      <button
                        onClick={handleExport}
                        disabled={isExporting}
                        className="flex items-center gap-1.5 text-xs bg-[#252525] hover:bg-[#333] border border-[#333] px-2.5 py-1 rounded transition-colors text-gray-300 disabled:opacity-50"
                        title="Export code to GitHub Gists"
                      >
                        {isExporting ? <Loader2 size={14} className="animate-spin" /> : <Github size={14} />}
                        Export
                      </button>

                      {sessionId && (
                        <button
                          onClick={copyShareLink}
                          className="flex items-center gap-1.5 text-xs bg-[#252525] hover:bg-[#333] border border-[#333] px-2.5 py-1 rounded transition-colors text-gray-300"
                          title="Copy session URL"
                        >
                          <Share2 size={14} /> Share
                        </button>
                      )}

                      {/* LIVE Viewer Indicator */}
                      {sessionId && liveViewers > 1 && (
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold bg-red-500/10 text-red-400 px-2.5 py-1 rounded-full border border-red-500/20 ml-2 shadow-[0_0_10px_rgba(239,68,68,0.1)]">
                          <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></div>
                          {liveViewers} Viewers
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Artifact Content */}
                  <ArtifactViewer code={currentCode} onSync={handleSync} />
                </motion.div>
              )}
            </AnimatePresence>
          </Panel>
        </PanelGroup>
      </div>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: #333;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #555;
        }
      `}</style>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="h-screen w-full flex items-center justify-center bg-[#141414]"><Loader2 className="animate-spin text-orange-400" /></div>}>
      <ChatApp />
    </Suspense>
  )
}
