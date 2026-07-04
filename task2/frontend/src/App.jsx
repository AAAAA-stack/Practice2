import { useState, useEffect, useRef } from 'react';
import { useReactMediaRecorder } from 'react-media-recorder';

function App() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  
  // Храним ID текущей активной сессии
  const [currentSessionId, setCurrentSessionId] = useState("");
  // Список всех сессий для боковой панели
  const [sessionsList, setSessionsList] = useState([]);
  
  // Сообщения активного чата
  const [messages, setMessages] = useState([]);

  const chatEndRef = useRef(null);

  const { status, startRecording, stopRecording, mediaBlobUrl } = useReactMediaRecorder({ 
    audio: true,
    video: false
  });

  // При первой загрузке приложения запрашиваем список сессий из базы и создаем новую стартовую
  useEffect(() => {
    fetchSessionsList();
    startNewSession();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (status === 'stopped' && mediaBlobUrl) {
      sendAudioToBackend(mediaBlobUrl);
    }
  }, [status, mediaBlobUrl]);

  // Получить список сессий с бэкенда
  const fetchSessionsList = async () => {
    try {
      const response = await fetch("http://localhost:8000/sessions/");
      const data = await response.json();
      if (data.status === "success") {
        setSessionsList(data.sessions);
      }
    } catch (err) {
      console.error("Не удалось загрузить список сессий:", err);
    }
  };

  // Загрузить историю конкретной сессии при клике в сайдбаре
  const handleSelectSession = async (sessionId) => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setCurrentSessionId(sessionId);
    setIsProcessing(true);

    try {
      const response = await fetch(`http://localhost:8000/history/${sessionId}`);
      const data = await response.json();
      if (data.status === "success") {
        if (data.history.length === 0) {
          setMessages([
            { role: 'system_log', text: `Сессия ${sessionId} пуста.` },
            { role: 'assistant', text: 'Я готов слушать.' }
          ]);
        } else {
          setMessages(data.history);
        }
      }
    } catch (err) {
      setMessages([{ role: 'system_log', text: 'Ошибка загрузки истории.' }]);
    } finally {
      setIsProcessing(false);
    }
  };

  // Инициализация абсолютно новой сессии (Генерация ID по таймстампу)
  const startNewSession = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    
    const newSessionId = `session_${Date.now().toString().slice(-6)}`;
    setCurrentSessionId(newSessionId);
    
    setMessages([
      { role: 'system_log', text: `Создана новая структура: ${newSessionId}` },
      { role: 'assistant', text: 'Привет, оператор. Это новая чистая сессия. Задавай контекст.' }
    ]);
  };

  const speakText = (text) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ru-RU';
    utterance.rate = 1.1;
    utterance.pitch = 0.9;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  const handleToggleRecord = () => {
    if (status === 'recording') {
      stopRecording();
    } else {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      startRecording();
    }
  };

  const sendAudioToBackend = async (audioUrl) => {
    setIsProcessing(true);
    try {
      const audioResponse = await fetch(audioUrl);
      const audioBlob = await audioResponse.blob();

      const formData = new FormData();
      formData.append("file", audioBlob, "recording.webm");
      // Динамически отправляем ID текущей выбранной сессии
      formData.append("session_id", currentSessionId); 

      const response = await fetch("http://localhost:8000/transcribe/", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      
      if (data.status === "success") {
        setMessages(prev => [
          ...prev,
          { role: 'user', text: data.recognized_text },
          { role: 'assistant', text: data.ai_response }
        ]);
        
        speakText(data.ai_response);
        // Обновляем список сессий в сайдбаре, так как в базе появилась новая запись
        fetchSessionsList(); 
      } else {
        setMessages(prev => [...prev, { role: 'system_log', text: `ОШИБКА: ${data.message}` }]);
      }
    } catch (error) {
      setMessages(prev => [...prev, { role: 'system_log', text: 'ОШИБКА СЕТИ: Бэкенд офлайн.' }]);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#060810] text-white font-mono">
      
      {/* ЛЕВАЯ ПАНЕЛЬ: СПИСОК СЕССИЙ (Клон Gemini) */}
      <div className="w-64 bg-[#0b0e17] border-r border-cyan-950 p-4 flex flex-col justify-between h-screen shrink-0">
        <div className="flex flex-col gap-5 overflow-hidden">
          
          {/* Кнопка создания новой сессии */}
          <button
            onClick={startNewSession}
            className="w-full py-2.5 px-4 rounded-lg border border-dashed border-cyan-700/50 text-cyan-400 hover:bg-cyan-950/20 hover:border-cyan-400 transition-all duration-200 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>+</span> НОВАЯ СЕССИЯ
          </button>

          {/* Список прошлых диалогов */}
          <div className="flex flex-col gap-1.5 overflow-y-auto flex-1 pr-1 scrollbar-thin scrollbar-thumb-cyan-950">
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest px-2 mb-1">История логов</p>
            
            {sessionsList.length === 0 ? (
              <p className="text-xs text-gray-600 px-2 italic">История пуста</p>
            ) : (
              sessionsList.map((sid) => (
                <button
                  key={sid}
                  onClick={() => handleSelectSession(sid)}
                  className={`w-full text-left py-2 px-3 rounded-md text-xs truncate transition-all duration-150 cursor-pointer ${
                    currentSessionId === sid
                      ? 'bg-cyan-950/40 text-cyan-400 border border-cyan-800/50 shadow-[0_0_10px_rgba(34,211,238,0.1)]'
                      : 'text-gray-400 hover:bg-[#121824] hover:text-gray-200'
                  }`}
                >
                  {`> ${sid}`}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Подвал сайдбара */}
        <div className="pt-2 border-t border-cyan-950/60 text-[10px] text-gray-600 text-center">
          ALEM_LLM_CORE // v4.0
        </div>
      </div>

      {/* ПРАВАЯ ЧАСТЬ: ТЕРМИНАЛ И КНОПКА ЗАПИСИ */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 relative overflow-hidden h-screen">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-950/10 via-transparent to-transparent pointer-events-none"></div>

        <div className="z-10 flex flex-col gap-5 w-full max-w-2xl h-[90vh] justify-center">
          
          {/* КНОПКА УПРАВЛЕНИЯ ЗВУКОМ */}
          <div className="flex justify-center">
            <button
              onClick={handleToggleRecord}
              disabled={isProcessing}
              className={`relative flex items-center justify-center w-24 h-24 rounded-full border-2 transition-all duration-300 outline-none cursor-pointer ${
                status === 'recording'
                  ? 'border-red-500 shadow-[0_0_30px_rgba(239,68,68,0.5)] scale-105' 
                  : isProcessing
                    ? 'border-yellow-500 shadow-[0_0_20px_rgba(234,179,8,0.3)] opacity-70 cursor-wait'
                    : 'border-cyan-500 shadow-[0_0_15px_rgba(34,211,238,0.2)] hover:shadow-[0_0_25px_rgba(34,211,238,0.5)]'
              }`}
            >
              {status === 'recording' && <span className="absolute w-full h-full rounded-full bg-red-500/10 animate-ping"></span>}
              {isProcessing && <span className="absolute w-full h-full rounded-full border-t-2 border-yellow-500 animate-spin"></span>}
              
              <div className="text-center z-10 text-[10px] font-bold tracking-wider">
                {status === 'recording' ? (
                  <span className="text-red-400 animate-pulse">REC</span>
                ) : isProcessing ? (
                  <span className="text-yellow-500">THINK</span>
                ) : (
                  <span className="text-cyan-400">LISTEN</span>
                )}
              </div>
            </button>
          </div>

          {/* ТЕРМИНАЛ ОТОБРАЖЕНИЯ ХРОНОЛОГИИ */}
          <div className="flex-1 border border-cyan-950 rounded-xl bg-[#070911]/95 shadow-[0_0_30px_rgba(0,0,0,0.8)] flex flex-col justify-between overflow-hidden max-h-[650px]">
            
            {/* Header */}
            <div className="px-4 py-2 border-b border-cyan-950 bg-cyan-950/10 flex items-center justify-between text-xs text-cyan-600">
              <span className="font-bold tracking-wider">ACTIVE_NODE // {currentSessionId}</span>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${status === 'recording' ? 'bg-red-500 animate-pulse' : 'bg-cyan-400'}`}></span>
                <span className="text-[9px] uppercase">{status}</span>
              </div>
            </div>

            {/* Лог сообщений */}
            <div className="flex-1 p-4 overflow-y-auto text-xs space-y-4 scrollbar-thin scrollbar-thumb-cyan-950">
              {messages.map((msg, index) => {
                if (msg.role === 'system_log') {
                  return (
                    <p key={index} className="text-gray-600 italic text-[11px]">
                      {"// "} {msg.text}
                    </p>
                  );
                }
                if (msg.role === 'user') {
                  return (
                    <div key={index} className="flex flex-col items-end">
                      <span className="text-[10px] text-cyan-500 font-bold mb-0.5 uppercase tracking-wider">Operator:</span>
                      <div className="p-2 bg-cyan-950/20 border border-cyan-900/40 rounded-lg max-w-[85%] text-cyan-100">
                        {msg.text}
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={index} className="flex flex-col items-start">
                    <span className="text-[10px] text-fuchsia-500 font-bold mb-0.5 uppercase tracking-wider">Alem_AI:</span>
                    <div className={`p-2 bg-fuchsia-950/10 border rounded-lg max-w-[85%] text-fuchsia-100 transition-all duration-300 ${
                      isSpeaking && index === messages.length - 1 
                        ? 'border-fuchsia-500 shadow-[0_0_10px_rgba(192,38,211,0.3)]' 
                        : 'border-fuchsia-950/60'
                    }`}>
                      {msg.text}
                    </div>
                  </div>
                );
              })}
              
              {isProcessing && (
                <p className="text-yellow-600 text-[11px] animate-pulse">
                  {"> "} Синхронизация с AlemLLM...
                </p>
              )}
              
              <div ref={chatEndRef} />
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}

export default App;