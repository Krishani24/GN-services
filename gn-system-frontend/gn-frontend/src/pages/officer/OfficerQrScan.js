// ── src/pages/officer/OfficerQrScan.js ────────────────────────────────────────
import React, { useEffect, useRef, useState } from 'react';
import { qrAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

export default function OfficerQrScan() {
  const [token, setToken] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const detectingRef = useRef(false);

  const stopCamera = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  };

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  const verifyCode = async (code) => {
    if (!code?.trim() || scanning) return;
    stopCamera();
    setScanning(true);
    setError('');
    setResult(null);
    try {
      const res = await qrAPI.scan(code.trim());
      setResult(res.data?.data || res.data);
      setToken('');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not verify this code.');
    } finally {
      setScanning(false);
    }
  };

  const startCamera = async () => {
    setError('');
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera QR scanning is unavailable in this browser. Paste the code shown below the citizen QR image.');
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(async () => {
        if (!videoRef.current || !streamRef.current) return;
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch (_) {
          stopCamera();
          setError('Could not start the camera preview. Paste the code shown below the QR image.');
          return;
        }
        timerRef.current = setInterval(async () => {
          if (detectingRef.current || !videoRef.current || videoRef.current.readyState < 2) return;
          detectingRef.current = true;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length && codes[0].rawValue) {
              stopCamera();
              verifyCode(codes[0].rawValue);
            }
          } catch (_) {
            setError('Could not read the QR image. Move the card closer or paste its code.');
            stopCamera();
          } finally {
            detectingRef.current = false;
          }
        }, 350);
      });
    } catch (err) {
      stopCamera();
      setError(err.name === 'NotAllowedError' ? 'Camera access was denied. Allow camera access in your browser, or paste the code.' : 'Could not start the camera. Paste the code shown below the QR image.');
    }
  };

  const handleScan = async (e) => {
    e.preventDefault();
    await verifyCode(token);
  };

  return (
    <div className="page-shell">
      <Sidebar role="gn" />
      <div className="main-area">
        <Topbar name="GN Officer" role="gn" />
        <div className="page-content">

          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>SERVICE FULFILLMENT</div>
              <h1 style={s.pageTitle}>QR Check-In</h1>
            </div>
          </div>

          <div className="card" style={{ padding:'24px 28px', maxWidth: 480 }}>
            <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.15em', color:'#fe7033', marginBottom:12 }}>ENTER APPOINTMENT QR CODE</div>
            <div style={{ fontSize:13, color:'#75777f', marginBottom:16 }}>
              Scan the citizen's appointment QR with your camera, or paste the code shown below their QR image.
            </div>
            {error && <div className="alert alert-error" style={{ marginBottom: 14, fontSize: 13 }}>{error}</div>}
            <button className="btn btn-outline" type="button" onClick={cameraOn ? stopCamera : startCamera} disabled={scanning} style={{ marginBottom: 16 }}>
              {cameraOn ? 'Stop Camera' : 'Scan with Camera'}
            </button>
            <video ref={videoRef} muted playsInline style={{ display: cameraOn ? 'block' : 'none', width: '100%', marginBottom: 16, borderRadius: 8 }} />
            <form onSubmit={handleScan}>
              <div className="input-group">
                <label className="input-label">QR Code</label>
                <input
                  className="input" value={token} onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste or type the appointment code…" autoFocus
                />
              </div>
              <button className="btn btn-secondary" type="submit" disabled={scanning || !token.trim()}>
                {scanning ? 'Verifying…' : 'Verify Code'}
              </button>
            </form>
          </div>

          {result && (
            <div className="card" style={{ padding:'20px 24px', marginTop:20, maxWidth: 480 }}>
              <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.15em', color:'#22c55e', marginBottom:10 }}>CHECK-IN CONFIRMED</div>
              <div style={{ fontWeight:700, color:'#0d2348', marginBottom:4 }}>{result.citizen?.name || 'Citizen'}</div>
              <div style={{ color:'#75777f', fontSize:13 }}>{(result.documentType || '').replace(/_/g, ' ') || result.timeSlot || ''}</div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

const s = {
  pageHeader: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:24 },
  pageSuper: { fontSize:11, fontWeight:700, letterSpacing:'0.2em', color:'#fe7033', marginBottom:4 },
  pageTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:28, color:'#0d2348' },
};
