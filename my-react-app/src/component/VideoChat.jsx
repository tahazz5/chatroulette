import { useEffect, useRef, useState } from 'react';

export default function VideoChat({ onBack }) {
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const controls = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('Initialisation…');
  const [canSearch, setCanSearch] = useState(false);
  const [hasMedia, setHasMedia] = useState(false);
  const [retry, setRetry] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    let closed = false;
    let stream;
    let socket;
    let active;
    let messages = Promise.resolve();
    const local = localVideo.current;
    const remote = remoteVideo.current;

    function send(message) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    }

    function clearCall() {
      if (active) {
        const { peer, timer } = active;
        active = null;
        clearTimeout(timer);
        peer.close();
      }
      remote.srcObject = null;
    }

    function releaseMedia() {
      stream?.getTracks().forEach(track => track.stop());
      if (local.srcObject === stream) local.srcObject = null;
    }

    function failCall(call) {
      if (active !== call) return;
      clearCall();
      send({ type: 'leave' });
      setStatus('La connexion vidéo a échoué. Tu peux relancer la recherche.');
      setCanSearch(true);
    }

    async function handleMessage(message, iceServers) {
      if (closed || socket.readyState !== WebSocket.OPEN) return;
      if (message.type === 'ready') {
        send({ type: 'search' });
      } else if (message.type === 'waiting') {
        setStatus('Recherche d’un partenaire…');
        setCanSearch(false);
      } else if (message.type === 'ended') {
        clearCall();
        setStatus('Le partenaire a quitté l’appel.');
        setCanSearch(true);
      } else if (message.type === 'matched') {
        clearCall();
        const peer = new RTCPeerConnection({ iceServers });
        const match = message.match;
        const call = { peer, match, candidates: [], timer: 0 };
        active = call;
        call.timer = setTimeout(() => failCall(call), 25000);
        setStatus('Connexion au partenaire…');
        setCanSearch(true);
        stream.getTracks().forEach(track => peer.addTrack(track, stream));
        peer.ontrack = event => {
          if (active === call) remote.srcObject = event.streams[0];
        };
        peer.onicecandidate = event => {
          if (active === call && event.candidate) {
            send({ type: 'signal', match, signal: { candidate: event.candidate } });
          }
        };
        peer.onconnectionstatechange = () => {
          if (active !== call) return;
          if (peer.connectionState === 'connected') {
            clearTimeout(call.timer);
            setStatus('En appel');
          }
          if (peer.connectionState === 'failed') failCall(call);
        };
        if (message.initiator) {
          await peer.setLocalDescription(await peer.createOffer());
          if (active === call) send({ type: 'signal', match, signal: { description: peer.localDescription } });
        }
      } else if (message.type === 'signal' && active?.match === message.match) {
        const call = active;
        const { peer, match, candidates } = call;
        const { description, candidate } = message.signal ?? {};
        if (description) {
          await peer.setRemoteDescription(description);
          for (const entry of candidates.splice(0)) await peer.addIceCandidate(entry);
          if (description.type === 'offer' && active === call) {
            await peer.setLocalDescription(await peer.createAnswer());
            if (active === call) send({ type: 'signal', match, signal: { description: peer.localDescription } });
          }
        } else if (candidate) {
          if (peer.remoteDescription) await peer.addIceCandidate(candidate);
          else candidates.push(candidate);
        }
      }
    }

    async function connect() {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
          throw new Error('Ouvre cette page sur localhost ou en HTTPS dans un navigateur compatible.');
        }
        const token = localStorage.getItem('authToken');
        const iceServers = JSON.parse(import.meta.env.VITE_ICE_SERVERS || '[]');
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (closed) return releaseMedia();

        local.srcObject = stream;
        setHasMedia(true);
        const url = new URL(import.meta.env.VITE_SIGNAL_URL || '/signal', location.href);
        if (url.protocol === 'http:' || url.protocol === 'https:') {
          url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        }
        socket = new WebSocket(url);
        socket.onopen = () => send({ type: 'auth', token });
        socket.onmessage = ({ data }) => {
          messages = messages.then(async () => {
            const message = JSON.parse(data);
            try {
              await handleMessage(message, iceServers);
            } catch {
              if (active && active.match === message.match) failCall(active);
            }
          });
        };
        socket.onclose = event => {
          if (closed) return;
          clearCall();
          releaseMedia();
          setHasMedia(false);
          setCanSearch(false);
          setRetry(event.code !== 1008);
          setStatus(event.code === 1008
            ? 'Session expirée. Reconnecte-toi pour reprendre.'
            : 'Connexion au serveur interrompue.');
        };
      } catch (error) {
        if (closed) return;
        releaseMedia();
        setHasMedia(false);
        setRetry(true);
        setStatus(error.name === 'NotAllowedError'
          ? 'Autorise la caméra et le micro pour rejoindre un appel.'
          : error.name === 'NotFoundError' ? 'Caméra ou micro introuvable.' : error.message);
      }
    }

    controls.current = {
      next() {
        clearCall();
        setCanSearch(false);
        setStatus('Recherche d’un partenaire…');
        send({ type: 'next' });
      },
      mute(value) {
        stream?.getAudioTracks().forEach(track => { track.enabled = !value; });
        setMuted(value);
      },
    };
    queueMicrotask(() => {
      if (!closed) void connect();
    });
    return () => {
      closed = true;
      controls.current = null;
      socket?.close();
      clearCall();
      releaseMedia();
    };
  }, [attempt]);

  return (
    <main className="min-h-screen bg-indigo-950 p-6 sm:p-10">
      <div className="mx-auto max-w-5xl">
        <button className="mb-6 text-indigo-200 hover:text-white" onClick={onBack}>← Quitter</button>
        <h1 className="text-3xl font-bold">Chat vidéo</h1>
        <p role="status" className="my-4 text-indigo-200">{status}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {[[localVideo, 'Toi'], [remoteVideo, 'Partenaire']].map(([ref, label]) => (
            <figure key={label} className="overflow-hidden rounded-xl bg-slate-950">
              <video ref={ref} autoPlay playsInline muted={ref === localVideo} controls={ref === remoteVideo}
                className="aspect-video w-full object-contain" />
              <figcaption className="px-4 py-2 text-indigo-200">{label}</figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {canSearch && (
            <button className="rounded-lg bg-violet-600 px-4 py-2" onClick={() => controls.current?.next()}>
              Partenaire suivant
            </button>
          )}
          {hasMedia && (
            <button className="rounded-lg bg-slate-700 px-4 py-2" onClick={() => controls.current?.mute(!muted)}>
              {muted ? 'Réactiver le micro' : 'Couper le micro'}
            </button>
          )}
          {retry && (
            <button className="rounded-lg bg-violet-600 px-4 py-2" onClick={() => {
              setRetry(false);
              setMuted(false);
              setStatus('Initialisation…');
              setAttempt(attempt + 1);
            }}>Réessayer</button>
          )}
        </div>
      </div>
    </main>
  );
}
