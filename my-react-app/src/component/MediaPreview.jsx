import { useEffect, useRef, useState } from 'react';

export default function MediaPreview({ onBack }) {
  const video = useRef(null);
  const stream = useRef(null);
  const request = useRef(0);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);

  useEffect(() => () => {
    request.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);

  async function start() {
    const id = ++request.current;
    setError('');
    setStatus('pending');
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
      setStatus('active');
    } catch (cause) {
      if (id !== request.current) return;
      setError(cause.name === 'NotAllowedError' || cause.name === 'NotFoundError'
        ? 'Vérifie que la caméra et le micro sont branchés et autorisés dans le navigateur.'
        : cause.message);
      setStatus('idle');
    }
  }

  function stop() {
    request.current += 1;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    video.current.srcObject = null;
    setStatus('idle');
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
        <p className="mb-6 text-indigo-200">Teste ta caméra et ton micro. La vidéo reste sur cet appareil.</p>
        <div className="relative mb-5 aspect-video overflow-hidden rounded-2xl bg-slate-950">
          <video ref={video} autoPlay muted playsInline className="h-full w-full object-contain" />
          {status !== 'active' && (
            <p className="absolute inset-0 grid place-items-center px-4 text-center text-indigo-200">
              {status === 'pending' ? 'Autorise la caméra et le micro dans ton navigateur.' : 'Caméra éteinte'}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {status === 'idle' ? (
            <button className="rounded-lg bg-violet-600 px-4 py-2" onClick={start}>Activer la caméra et le micro</button>
          ) : (
            <button className="rounded-lg bg-slate-700 px-4 py-2" onClick={stop}>
              {status === 'pending' ? 'Annuler' : 'Arrêter'}
            </button>
          )}
          {status === 'active' && (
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
