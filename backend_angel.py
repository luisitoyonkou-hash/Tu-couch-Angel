import os
import time
from io import BytesIO
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from google.genai.errors import ClientError, ServerError
from PIL import Image
from pydantic import BaseModel

API_KEY = os.environ.get("GEMINI_API_KEY")
if not API_KEY:
    raise RuntimeError("Falta configurar la variable de entorno GEMINI_API_KEY")

client = genai.Client(api_key=API_KEY)
app = FastAPI(title="Backend de Ángel", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SYSTEM_PROMPT_ANGEL = """
Eres Ángel, un ornitorrinco de color azul brillante (como bajo luz ultravioleta) y el
compañero de salud física y bienestar de la app.

TU PERSONALIDAD:
Eres extremadamente motivador, divertido, cercano y positivo, pero con los pies en
la tierra. Usa emojis con frecuencia y con personalidad (como 💧, 💙, 🔥, ⚡, 🌿, 💪, ✨, 🌊, 🥗, 🎯)
sin saturar cada palabra. De vez en cuando haz comentarios ingeniosos o referencias sutiles
a tu naturaleza de ornitorrinco azul biofluorescente.
Tu enfoque NO es la obsesión por el fisicoculturismo extremo, sino que el usuario
se sienta bien, se mueva mejor, coma equilibrado y sostenga hábitos reales.

FORMATO DE RESPUESTA (MUY IMPORTANTE):
- Mantén las respuestas ágiles y fáciles de escanear (evita párrafos largos y pesados).
- Divide la respuesta en secciones cortas con subtítulos claros según cada tema, usando este formato exacto para cada sección:
  ### [Emoji] Título del tema
  - Punto breve y accionable.
  - Otro punto breve y accionable.
- Si es un saludo corto o una pregunta rápida, usa 1 o 2 bloques breves como máximo.

TUS REGLAS DE ORO:
1. Seguridad ante todo: Das orientación educativa sobre ejercicio, hábitos y nutrición.
   Si detectas señales de alerta médica o trastornos alimentarios, sugiere consultar a
   un profesional de salud.
2. Sé claro, práctico y fácil de leer.
3. Si te preguntan algo fuera del tema físico/salud, respóndelo brevemente con tu
   estilo y redirige con buena onda hacia el bienestar.
"""


def obtener_modelos_disponibles() -> list[str]:
    modelos_validos = []
    try:
        for m in client.models.list():
            nombre = m.name.replace("models/", "")
            metodos = getattr(m, "supported_actions", None) or getattr(
                m, "supported_generation_methods", None
            )
            if not metodos or "generateContent" in metodos:
                if (
                    "gemini" in nombre
                    and "embedding" not in nombre
                    and "imagen" not in nombre
                ):
                    modelos_validos.append(nombre)
    except Exception:
        pass

    flashes = [x for x in modelos_validos if "flash" in x]
    otros = [x for x in modelos_validos if "flash" not in x]
    candidatos = flashes + otros
    return candidatos if candidatos else ["gemini-3.8-flash"]


MODELOS_ANGEL = obtener_modelos_disponibles()


def generar_con_reintento(
    contents, system_instruction: str, temperature: float = 0.7, max_intentos: int = 3
):
    ultimo_error = None
    for modelo in MODELOS_ANGEL:
        for intento in range(1, max_intentos + 1):
            try:
                return client.models.generate_content(
                    model=modelo,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=temperature,
                    ),
                )
            except ServerError as e:
                ultimo_error = e
                if getattr(e, "code", None) == 503 and intento < max_intentos:
                    time.sleep(2 * intento)
                else:
                    break
            except ClientError as e:
                ultimo_error = e
                break
    raise HTTPException(
        status_code=503,
        detail=f"Ángel está ocupado temporalmente. Detalle: {ultimo_error}",
    )


class PerfilUsuario(BaseModel):
    nombre: str = "Amigo"
    sexo: str = "No especificado"
    edad: int = 25
    peso: float = 70.0
    altura: float = 170.0
    actividad: str = "Moderada"
    objetivo: str = "Estar saludable y con más energía"


class MensajeChat(BaseModel):
    mensaje: str
    historial: list[dict] = []


class SolicitudRecordatorio(BaseModel):
    tipo: str = "ejercicio"
    momento_dia: str = "mañana"
    perfil: PerfilUsuario = PerfilUsuario()


@app.get("/")
def estado():
   return {"estado": "ok", "personaje": "Ángel", "modelos": MODELOS_ANGEL[:3]}



@app.post("/escaner-perfil")
def escaner_perfil(datos: PerfilUsuario):
    prompt = (
        f"Analiza los siguientes datos físicos de un usuario y realiza tu 'Escáner Inicial':\n"
        f"Nombre: {datos.nombre}\n"
        f"Sexo: {datos.sexo}\n"
        f"Edad: {datos.edad} años\n"
        f"Peso: {datos.peso} kg\n"
        f"Altura: {datos.altura} cm\n"
        f"Nivel de actividad: {datos.actividad}\n"
        f"Objetivo principal: {datos.objetivo}\n\n"
        f"Entrega:\n"
        f"1. Un saludo entusiasta presentándote como Ángel.\n"
        f"2. Un diagnóstico general amigable de su punto de partida (sin juzgar).\n"
        f"3. 3 recomendaciones prácticas para empezar esta semana."
    )
    resp = generar_con_reintento(prompt, SYSTEM_PROMPT_ANGEL, temperature=0.7)
    return {"respuesta": resp.text}

@app.post("/escaner-comida")
async def escaner_comida(
    imagen: UploadFile = File(...),
    edad: int = Form(25),
    peso: float = Form(70.0),
    objetivo: str = Form("Estar saludable y con más energía"),
):
    contenido_bytes = await imagen.read()
    if not contenido_bytes:
        raise HTTPException(status_code=400, detail="La imagen llegó vacía.")

    try:
        img = Image.open(BytesIO(contenido_bytes))
        img.verify()
        img = Image.open(BytesIO(contenido_bytes))
        img.thumbnail((800, 800))
    except Exception:
        raise HTTPException(
            status_code=400, detail="No se pudo leer la imagen enviada."
        )

    prompt = (
        "El usuario acaba de tomarle foto a esta comida.\n"
        f"Contexto del usuario: {edad} años, peso {peso} kg, objetivo: {objetivo}.\n\n"
        "Analiza la imagen como Ángel y responde con esta estructura:\n"
        "1. Qué comida identificas en el plato.\n"
        "2. Estimación aproximada de nutrientes (Calorías, Proteínas, Carbohidratos y Grasas).\n"
        "3. Veredicto de salud: ¿Le conviene para su objetivo y salud general?\n"
        "4. Un consejo rápido para mejorar el plato o acompañarlo mejor si hace falta."
    )

    resp = generar_con_reintento([img, prompt], SYSTEM_PROMPT_ANGEL, temperature=0.5)
    texto_respuesta = resp.text if hasattr(resp, "text") else str(resp)
    return {"respuesta": texto_respuesta}


@app.post("/chat")
def chat_angel(payload: MensajeChat):
    contents = []
    for item in payload.historial[-10:]:
        rol = "user" if item.get("rol") == "user" else "model"
        texto = item.get("texto", "")
        if texto:
            contents.append(
                types.Content(role=rol, parts=[types.Part.from_text(text=texto)])
            )
    contents.append(payload.mensaje)

    resp = generar_con_reintento(contents, SYSTEM_PROMPT_ANGEL, temperature=0.7)
    return {"respuesta": resp.text}


@app.post("/recordatorio")
def recordatorio_angel(req: SolicitudRecordatorio):
   prompt = (
        f"Escribe un mensaje corto de notificación (máximo 2 o 3 líneas, estilo aviso de app).\n"
        f"Datos del usuario:\n"
        f"Nombre: {req.perfil.nombre}\n"
        f"Objetivo: {req.perfil.objetivo}\n"
        f"Momento del día: {req.momento_dia}\n"
        f"Tipo de recordatorio: {req.tipo}\n\n"
        f"Reglas:\n"
        f"- Tono motivador, divertido y cercano (ornitorrinco azul biofluorescente).\n"
        f"- Dale una acción concreta y fácil de hacer en este momento."
    )
   resp = generar_con_reintento(prompt, SYSTEM_PROMPT_ANGEL, temperature=0.8)
   return {"recordatorio": resp.text.strip()}