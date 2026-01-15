from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import whisper
import asyncio
# Assume you already have these from your original code
# from your_module import get_llm_response, tts, args

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model = whisper.load_model("tiny.en")  # or tiny/base for faster POC

SAMPLE_RATE = 16000
BYTES_PER_SECOND = SAMPLE_RATE * 2  # int16 = 2 bytes

@app.websocket("/voice")
async def voice_websocket(websocket: WebSocket):
    await websocket.accept()
    print("Client connected")

    audio_buffer = bytearray()

    try:
        while True:
            data = await websocket.receive_bytes()
            audio_buffer.extend(data)

            # Process every ~2.5–4 seconds of audio
            if len(audio_buffer) >= BYTES_PER_SECOND * 3:
                # Convert raw bytes → float32 for Whisper
                audio_np = np.frombuffer(audio_buffer, dtype=np.int16).astype(np.float32) / 32768.0
                audio_buffer = bytearray()  # reset (simple, no overlap)

                print("Processing audio...")

                # Transcribe (blocking - ok for POC)
                result = model.transcribe(audio_np, fp16=False, language="en")
                text = result["text"].strip()
                print(text)
                #if text and len(text) > 3:  # basic filter
                    #print(f"USER: {text}")

                    #response_text = get_llm_response(text)  # your function

                    #print(f"AI: {response_text}")

                    # Generate TTS (your existing code)
                    #sr, audio_array = tts.long_form_synthesize(
                    #    response_text,
                    #    audio_prompt_path=args.voice,
                    #    exaggeration=0.65,
                    #    cfg_weight=0.55
                    #)

                    # Send back as raw PCM int16
                    #pcm_bytes = (audio_array * 32767).astype(np.int16).tobytes()

                    #await websocket.send_bytes(pcm_bytes)

                    # Optional: send text too
                    #await websocket.send_json({"type": "text", "content": response_text})

    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as e:
        print(f"Error: {e}")