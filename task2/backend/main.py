from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel
import tempfile
import os
from openai import AsyncOpenAI

# Импортируем новую функцию
from database import save_message, get_session_history, get_all_sessions

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

print("Загрузка модели Whisper...")
model = WhisperModel("base", device="cpu", compute_type="int8")
print("Модель Whisper успешно загружена!")

alem_client = AsyncOpenAI(
    api_key=os.getenv("ALEM_API_KEY"),
    base_url="https://llm.alem.ai/v1"
)

# --- НОВЫЙ ЭНДПОИНТ: Получить список всех сессий ---
@app.get("/sessions/")
async def list_sessions():
    try:
        sessions = await get_all_sessions()
        return {"status": "success", "sessions": sessions}
    except Exception as e:
        return {"status": "error", "message": str(e)}

# --- НОВЫЙ ЭНДПОИНТ: Загрузить историю конкретной сессии ---
@app.get("/history/{session_id}")
async def load_history(session_id: str):
    try:
        history = await get_session_history(session_id)
        return {"status": "success", "history": history}
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.post("/transcribe/")
async def transcribe_audio(file: UploadFile = File(...), session_id: str = Form(...)):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as tmp_file:
        content = await file.read()
        tmp_file.write(content)
        tmp_path = tmp_file.name

    try:
        print(f"Прилетел запрос для сессии: {session_id}")
        segments, info = model.transcribe(tmp_path, beam_size=5)
        user_text = "".join([segment.text for segment in segments]).strip()
        print(f"1. Услышал: {user_text}")
        
        if not user_text:
            return {"status": "error", "message": "Ничего не услышал"}

        await save_message(session_id, "user", user_text)
        raw_history = await get_session_history(session_id)
        
        messages = [
            {"role": "system", "content": "Ты — ИИ-ассистент с киберпанк-интерфейсом. Отвечай кратко, емко и по делу, максимум 2-3 предложения."}
        ]
        for msg in raw_history:
            messages.append({"role": msg["role"], "content": msg["text"]})
            
        chat_completion = await alem_client.chat.completions.create(
            model="alemllm",
            messages=messages,
            max_tokens=300
        )
        
        ai_response = chat_completion.choices[0].message.content
        print(f"5. Ответ LLM: {ai_response}")
        
        await save_message(session_id, "assistant", ai_response)
        
        return {
            "status": "success",
            "recognized_text": user_text,
            "ai_response": ai_response
        }
    except Exception as e:
        print(f"!!! ОШИБКА: {str(e)}")
        return {"status": "error", "message": str(e)}
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)