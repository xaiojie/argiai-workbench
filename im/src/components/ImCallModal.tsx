import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Volume2, X } from 'lucide-react';
import { imApi, type AuthMe } from '../lib/imApi';

export interface ActiveCallSession {
  id: string;
  channel_id: string;
  call_type: 'audio' | 'video';
  caller_user_id: string;
  caller_name: string;
  callee_user_id: string;
  callee_name: string;
  status: string;
  offer_sdp: string;
  answer_sdp: string;
  caller_ice: any[];
  callee_ice: any[];
}

export const ImCallModal: React.FC<{
  me: AuthMe;
  call: ActiveCallSession;
  iceServers: RTCIceServer[];
  onClose: () => void;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, call, iceServers, onClose, onToast }) => {
  const isCaller = call.caller_user_id === me.user_id;
  const peerName = isCaller ? call.callee_name : call.caller_name;
  const isVideo = call.call_type === 'video';

  const [status, setStatus] = useState<string>(call.status);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(!isVideo);
  const [elapsed, setElapsed] = useState(0);
  const [mediaErr, setMediaErr] = useState('');

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const appliedIceCountRef = useRef(0);
  const remoteDescSetRef = useRef(false);

  const cleanupMedia = () => {
    try {
      pcRef.current?.close();
    } catch {
      // ignore
    }
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    localStreamRef.current = null;
  };

  const setupPeerConnection = async (mode: 'caller' | 'callee', remoteOfferSdp?: string) => {
    setMediaErr('');
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function' || typeof RTCPeerConnection === 'undefined') {
      setMediaErr('当前浏览器或非 HTTPS 环境无法调用麦克风/摄像头（请使用 HTTPS 域名如 https://argi.papaclaoud.top/im/ 访问）');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
      localStreamRef.current = stream;
      if (localVideoRef.current && isVideo) {
        localVideoRef.current.srcObject = stream;
      }
      const pc = new RTCPeerConnection({ iceServers: iceServers.length ? iceServers : [{ urls: 'stun:stun.l.google.com:19302' }] });
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          imApi.signalCall(call.id, { action: 'ice', ice_candidate: ev.candidate.toJSON() }).catch(() => {});
        }
      };

      pc.ontrack = (ev) => {
        const [remoteStream] = ev.streams;
        if (!remoteStream) return;
        if (isVideo && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
      };

      if (mode === 'callee' && remoteOfferSdp) {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: remoteOfferSdp }));
        remoteDescSetRef.current = true;
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await imApi.signalCall(call.id, { action: 'answer', sdp: answer.sdp || '' });
        setStatus('active');
      }
      return pc;
    } catch (e: any) {
      setMediaErr(e?.message || '无法打开麦克风或摄像头，请检查浏览器权限与 HTTPS 环境');
      return null;
    }
  };

  // Caller initializes local stream + offer if needed; callee waits for Accept button
  useEffect(() => {
    let alive = true;
    if (isCaller) {
      (async () => {
        const pc = await setupPeerConnection('caller');
        if (!pc || !alive) return;
        if (!call.offer_sdp) {
          // Offer already sent on startCall when possible, otherwise create now
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
          } catch {
            // ignore
          }
        }
      })();
    }
    return () => {
      alive = false;
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.id]);

  // Poll signaling state while ringing/active
  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const res = await imApi.getCallState(call.id);
        const latest = res.item;
        if (!latest) return;
        setStatus(latest.status);
        if (['ended', 'rejected', 'missed'].includes(latest.status)) {
          cleanupMedia();
          onToast(latest.status === 'rejected' ? '对方已拒绝通话' : '通话已结束');
          onClose();
          return;
        }
        const pc = pcRef.current;
        if (pc) {
          if (isCaller && latest.answer_sdp && !remoteDescSetRef.current) {
            await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: latest.answer_sdp }));
            remoteDescSetRef.current = true;
          }
          const peerIce = isCaller ? latest.callee_ice || [] : latest.caller_ice || [];
          if (remoteDescSetRef.current && peerIce.length > appliedIceCountRef.current) {
            for (let i = appliedIceCountRef.current; i < peerIce.length; i++) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(peerIce[i]));
              } catch {
                // ignore
              }
            }
            appliedIceCountRef.current = peerIce.length;
          }
        }
      } catch {
        // ignore transient poll errors
      }
    }, 1500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.id, isCaller]);

  // Call duration timer
  useEffect(() => {
    if (status !== 'active') return;
    const t = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [status]);

  const handleAccept = async () => {
    if (!call.offer_sdp) {
      await imApi.signalCall(call.id, { action: 'answer', sdp: '' }).catch(() => {});
      setStatus('active');
      return;
    }
    await setupPeerConnection('callee', call.offer_sdp);
  };

  const handleHangup = async (act: 'end' | 'reject') => {
    cleanupMedia();
    try {
      await imApi.signalCall(call.id, { action: act });
    } catch {
      // ignore
    }
    onClose();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleCamera = () => {
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-panel border border-line shadow-2xl overflow-hidden text-ink">
        <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            {isVideo ? <Video className="w-4 h-4 text-brand" /> : <Phone className="w-4 h-4 text-brand" />}
            <span>{isVideo ? '实时视频通话' : '实时语音通话'} · WebRTC P2P</span>
          </div>
          <button
            type="button"
            onClick={() => handleHangup(status === 'ringing' && !isCaller ? 'reject' : 'end')}
            className="p-1.5 rounded-lg text-muted hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center gap-4">
          {isVideo ? (
            <div className="relative w-full aspect-video rounded-2xl bg-black/90 overflow-hidden flex items-center justify-center">
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-28 h-20 rounded-xl object-cover border border-white/25 absolute bottom-2.5 right-2.5 bg-black"
              />
              {status !== 'active' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white text-xs font-medium">
                  {isCaller ? `正在呼叫 ${peerName}…` : `${peerName} 邀请你视频通话`}
                </div>
              )}
            </div>
          ) : (
            <div className="py-6 flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
                <Volume2 className="w-8 h-8" />
              </div>
              <div className="text-base font-bold">{peerName}</div>
              <div className="text-xs text-muted">
                {status === 'active'
                  ? `通话中 · ${mm}:${ss}`
                  : isCaller
                    ? '正在等待对方接听…'
                    : '来电振铃中…'}
              </div>
            </div>
          )}
          <audio ref={remoteAudioRef} autoPlay />

          {mediaErr && (
            <div className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs">
              {mediaErr}
            </div>
          )}

          <div className="flex items-center justify-center gap-3 pt-1">
            {!isCaller && status === 'ringing' ? (
              <>
                <button
                  type="button"
                  onClick={handleAccept}
                  className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-4 h-4" /> 接听
                </button>
                <button
                  type="button"
                  onClick={() => handleHangup('reject')}
                  className="px-5 py-2.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" /> 拒绝
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`p-3 rounded-2xl border cursor-pointer ${muted ? 'bg-red-500/15 border-red-500/30 text-red-500' : 'bg-surface border-line text-ink'}`}
                  title={muted ? '取消静音' : '静音'}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                {isVideo && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`p-3 rounded-2xl border cursor-pointer ${camOff ? 'bg-red-500/15 border-red-500/30 text-red-500' : 'bg-surface border-line text-ink'}`}
                    title={camOff ? '开启摄像头' : '关闭摄像头'}
                  >
                    {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleHangup('end')}
                  className="px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" /> 挂断
                </button>
              </>
            )}
          </div>
          <div className="text-[10px] text-muted text-center">
            1v1 WebRTC 端到端加密信令 · 需 HTTPS 域名与浏览器麦克风/摄像头授权；多人会议与 AI 实时语音可在后台配置 LiveKit / TRTC
          </div>
        </div>
      </div>
    </div>
  );
};
