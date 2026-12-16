import { useEffect, useRef, useState } from 'react';

function MicrophoneLevel({ stream }) {
  const meter = useRef(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let context;
    let frame;
    let disposed = false;
    async function listen() {
      try {
        context = new AudioContext();
        await context.resume();
        if (disposed) return;
        const analyser = context.createAnalyser();
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        function update() {
          analyser.getFloatTimeDomainData(samples);
          let energy = 0;
          for (const sample of samples) energy += sample * sample;
          const rms = Math.sqrt(energy / samples.length);
          // Map the range from -60 dBFS to 0 dBFS onto the meter.
          meter.current.value = rms ? Math.max(0, 1 + Math.log10(rms) / 3) : 0;
          frame = requestAnimationFrame(update);
        }
        update();
      } catch {
        if (!disposed) setUnavailable(true);
      }
    }
    listen();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      context?.close();
    };
  }, [stream]);

  if (unavailable) return <p>Mesure du volume indisponible dans ce navigateur.</p>;
  return (
    <label className="flex flex-wrap items-center gap-3">
      Parle pour tester le micro
      <meter ref={meter} className="h-5 min-w-32 flex-1" min="0" max="1" />
    </label>
  );
}

export default function MediaPreview({ onBack }) {
  const video = useRef(null);
  const stream = useRef(null);
  const request = useRef(0);
  const [activeStream, setActiveStream] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);

  useEffect(() => () => {
    request.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);

  async function start() {
    const id = ++request.current;
    setError('');
    setPending(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Utilise HTTPS ou localhost pour accéder à tes appareils.');
      }
      const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (id !== request.current) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = media;
      video.current.srcObject = media;
      setMuted(false);
      setActiveStream(media);
      setPending(false);
    } catch (cause) {
      if (id !== request.current) return;
      const messages = {
        NotAllowedError: 'Autorise la caméra et le micro dans les paramètres du site, puis réessaie.',
        NotFoundError: 'Caméra ou micro introuvable. Vérifie les branchements, puis réessaie.',
        NotReadableError: 'Ferme les autres applications qui utilisent la caméra ou le micro, puis réessaie.',
      };
      setError(messages[cause.name] || cause.message);
      setPending(false);
    }
  }

  function stop() {
    request.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setActiveStream(null);
    video.current.srcObject = null;
    setPending(false);
  }

  function toggleMicrophone() {
    stream.current.getAudioTracks().forEach(track => { track.enabled = muted; });
    setMuted(!muted);
  }

  return (
    <main className="min-h-screen bg-linear-to-br from-purple-900 to-indigo-950 p-6 sm:p-12">
      <div className="mx-auto max-w-3xl">
        <button className="mb-8 text-indigo-200 hover:text-white" onClick={onBack}>← Retour</button>
        <h1 className="mb-2 text-3xl font-bold">Aperçu vidéo</h1>
        <p className="mb-6 text-indigo-200">Teste ta caméra et ton micro. Le son et la vidéo restent sur cet appareil.</p>
        <div className="relative mb-5 aspect-video overflow-hidden rounded-2xl bg-slate-950">
          <video ref={video} autoPlay muted playsInline className="h-full w-full object-contain" />
          {!activeStream && (
            <p className="absolute inset-0 grid place-items-center px-4 text-center text-indigo-200">
              {pending ? 'Autorise la caméra et le micro dans ton navigateur.' : 'Caméra éteinte'}
            </p>
          )}
        </div>
        {activeStream && (
          <div className="mb-5 rounded-xl bg-slate-950/45 px-4 py-3 text-indigo-100">
            {muted ? <p>Micro coupé</p> : <MicrophoneLevel stream={activeStream} />}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {!activeStream && !pending ? (
            <button className="rounded-lg bg-violet-600 px-4 py-2" onClick={start}>Activer la caméra et le micro</button>
          ) : (
            <button className="rounded-lg bg-slate-700 px-4 py-2" onClick={stop}>
              {pending ? 'Annuler' : 'Arrêter'}
            </button>
          )}
          {activeStream && (
            <button className="rounded-lg bg-slate-700 px-4 py-2" onClick={toggleMicrophone}>
              {muted ? 'Réactiver le micro' : 'Couper le micro'}
            </button>
          )}
        </div>
        {error && <p role="alert" className="mt-4 text-rose-200">{error}</p>}
      </div>
    </main>
  );
}
