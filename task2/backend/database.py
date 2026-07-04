import os
import httpx
from dotenv import load_dotenv

load_dotenv()

NOCODB_API_TOKEN = os.getenv("NOCODB_API_TOKEN")
NOCODB_BASE_URL = os.getenv("NOCODB_BASE_URL")

HEADERS = {
    "xc-token": NOCODB_API_TOKEN,
    "Content-Type": "application/json"
}

async def save_message(session_id: str, role: str, text: str):
    """Сохраняет новое сообщение в таблицу."""
    async with httpx.AsyncClient() as client:
        payload = [
            {
                "fields": {
                    "session_id": session_id,
                    "role": role,
                    "text": text
                }
            }
        ]
        response = await client.post(NOCODB_BASE_URL, json=payload, headers=HEADERS)
        if response.status_code >= 400:
            print(f"!!! ОШИБКА ПРИ СОХРАНЕНИИ: {response.text}")
        response.raise_for_status() 
        return response.json()

async def get_session_history(session_id: str, limit: int = 10):
    """Достает последние сообщения сессии."""
    async with httpx.AsyncClient() as client:
        params = {
            "where": f"(session_id,eq,{session_id})",
            "pageSize": 50 
        }
        response = await client.get(NOCODB_BASE_URL, params=params, headers=HEADERS)
        if response.status_code >= 400:
            print(f"!!! ОШИБКА ПРИ ЧТЕНИИ ИСТОРИИ: {response.text}")
        response.raise_for_status()
        
        # Универсальная обработка (работает и с records, и с list, с вложенностью и без)
        res_json = response.json()
        data = res_json.get("records") or res_json.get("list") or []
        
        history = []
        for item in data:
            fields = item.get("fields", item)
            history.append({
                "role": fields.get("role"),
                "text": fields.get("text")
            })
        return history[-limit:]

async def get_all_sessions():
    """Возвращает список всех уникальных session_id из базы данных."""
    async with httpx.AsyncClient() as client:
        # Убрали проблемный параметр sort, чтобы избежать ошибки 400
        params = {
            "pageSize": 100
        }
        response = await client.get(NOCODB_BASE_URL, params=params, headers=HEADERS)
        if response.status_code >= 400:
            print(f"!!! ОШИБКА ПРИ ЗАГРУЗКЕ ПАНЕЛИ СЕССИЙ: {response.text}")
        response.raise_for_status()
        
        res_json = response.json()
        data = res_json.get("records") or res_json.get("list") or []
        
        unique_sessions = []
        for item in data:
            fields = item.get("fields", item)
            sid = fields.get("session_id")
            
            if sid and sid not in unique_sessions:
                unique_sessions.append(sid)
                
        # Переворачиваем список, чтобы самые свежие сессии были наверху
        return list(reversed(unique_sessions))