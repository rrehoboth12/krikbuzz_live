import { useEffect, useRef, useState } from 'react';

export function useMatchSocket(matchId = 'demo') {
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [status, setStatus] = useState('connecting');
  const lastSeqRef = useRef(-1);

  useEffect(() => {
    let ws;
    let retryTimeout;

    const connect = () => {
      setStatus('connecting');
      const wsUrl = `ws://localhost:4000/ws?matchId=${matchId}&since=${lastSeqRef.current}`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => setStatus('live');

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        if (msg.type === 'ball') {
          if (msg.seq <= lastSeqRef.current) return; // deduplicate
          lastSeqRef.current = msg.seq;
          setBalls((prev) => [...prev, msg]);
        } else if (msg.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b))
          );
        } else if (msg.type === 'chat') {
          setChat((prev) => [...prev.slice(-49), msg]);
        } else if (msg.type === 'match_reset') {
          lastSeqRef.current = -1;
          setBalls([]);
        }
      };

      ws.onclose = () => {
        setStatus('reconnecting');
        retryTimeout = setTimeout(connect, 1500);
      };
    };

    connect();
    return () => {
      clearTimeout(retryTimeout);
      ws?.close();
    };
  }, [matchId]);

  return { balls, chat, status };
}