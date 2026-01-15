// src/components/VoiceChat.tsx
import { useRef, useState, useEffect } from 'react';

export default function VoiceChat() {
    const [status, setStatus] = useState('Ready');
    const [isConnected, setIsConnected] = useState(false);

    const wsRef = useRef<WebSocket | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const processorRef = useRef<ScriptProcessorNode | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    // IMPORTANT: Change this to match your TTS output sample rate
    const TTS_SAMPLE_RATE = 22050;  // ← most common Coqui values: 22050, 24000, 44100

    const connectWebSocket = () => {
        const ws = new WebSocket('/voice');  // ← uses Vite proxy
        wsRef.current = ws;

        ws.onopen = () => {
            console.log('WebSocket connected');
            setIsConnected(true);
            setStatus('Connected – speak now');
        };

        ws.onclose = () => {
            setIsConnected(false);
            setStatus('Disconnected... reconnecting');
            setTimeout(connectWebSocket, 2000);
        };

        ws.onmessage = (event) => {
            if (typeof event.data === 'string') {
                try {
                    const msg = JSON.parse(event.data);
                    console.log('AI:', msg.content);
                } catch {}
            } else {
                // Binary PCM audio response
                event.data.arrayBuffer().then((buffer: ArrayBuffer) => {
                    const audioCtx = new AudioContext({ sampleRate: TTS_SAMPLE_RATE });
                    audioCtx.decodeAudioData(buffer, (decoded) => {
                        const source = audioCtx.createBufferSource();
                        source.buffer = decoded;
                        source.connect(audioCtx.destination);
                        source.start();
                    });
                });
            }
        };
    };

    const start = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;

            audioContextRef.current = new AudioContext({ sampleRate: 16000 });
            const source = audioContextRef.current.createMediaStreamSource(stream);

            processorRef.current = audioContextRef.current.createScriptProcessor(8192, 1, 1);

            source.connect(processorRef.current);
            processorRef.current.connect(audioContextRef.current.destination);

            processorRef.current.onaudioprocess = (e) => {
                const input = e.inputBuffer.getChannelData(0);
                const int16 = new Int16Array(input.length);
                for (let i = 0; i < input.length; i++) {
                    const s = Math.max(-1, Math.min(1, input[i]));
                    int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }
                if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(int16.buffer);
                }
            };

            connectWebSocket();

        } catch (err) {
            setStatus(`Error: ${(err as Error).message}`);
        }
    };

    const stop = () => {
        processorRef.current?.disconnect();
        audioContextRef.current?.close();
        wsRef.current?.close();
        streamRef.current?.getTracks().forEach(t => t.stop());
        setStatus('Stopped');
        setIsConnected(false);
    };

    useEffect(() => () => stop(), []);

    return (
        <div style={{ padding: '2rem', maxWidth: '600px', margin: '0 auto' }}>
            <h2>Voice Chat POC</h2>
            <div style={{
                margin: '1rem 0',
                fontWeight: 'bold',
                color: isConnected ? '#2e7d32' : '#d32f2f'
            }}>
                Status: {status}
            </div>

            <div style={{ display: 'flex', gap: '1rem' }}>
                <button onClick={start} disabled={isConnected}>
                    Start Talking
                </button>
                <button onClick={stop} style={{ background: '#d32f2f', color: 'white' }}>
                    Stop
                </button>
            </div>
        </div>
    );
}