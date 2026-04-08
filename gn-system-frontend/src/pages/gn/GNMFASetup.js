import React, { useState, useEffect } from 'react';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Loader from '../../components/common/Loader';

const GNMFASetup = () => {
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState(null);
  const [secret, setSecret] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1); // 1: setup, 2: verify, 3: enabled

  useEffect(() => {
    // Check if MFA is already enabled
    checkMFAStatus();
  }, []);

  const checkMFAStatus = async () => {
    try {
      // This would check the current user's MFA status
      // For now, we'll simulate it
      const response = await fetch('/api/gn/mfa-status');
      const data = await response.json();
      setMfaEnabled(data.enabled);
      if (data.enabled) {
        setStep(3);
      }
    } catch (error) {
      console.error('Error checking MFA status:', error);
    }
  };

  const setupMFA = async () => {
    setLoading(true);
    try {
      // Generate TOTP secret and QR code
      const response = await fetch('/api/gn/setup-mfa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await response.json();

      setSecret(data.secret);
      setQrCodeUrl(data.qrCodeUrl);
      setStep(2);
    } catch (error) {
      console.error('Error setting up MFA:', error);
      alert('Failed to setup MFA. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verifyMFA = async () => {
    if (!verificationCode.trim()) {
      alert('Please enter the verification code');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/gn/verify-mfa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: verificationCode }),
      });

      if (response.ok) {
        setMfaEnabled(true);
        setStep(3);
        alert('MFA has been successfully enabled!');
      } else {
        alert('Invalid verification code. Please try again.');
      }
    } catch (error) {
      console.error('Error verifying MFA:', error);
      alert('Failed to verify MFA code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const disableMFA = async () => {
    if (!window.confirm('Are you sure you want to disable MFA? This will make your account less secure.')) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/gn/disable-mfa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        setMfaEnabled(false);
        setStep(1);
        setQrCodeUrl(null);
        setSecret('');
        setVerificationCode('');
        alert('MFA has been disabled.');
      } else {
        alert('Failed to disable MFA. Please try again.');
      }
    } catch (error) {
      console.error('Error disabling MFA:', error);
      alert('Failed to disable MFA. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="mfa-setup">
      <h1>Multi-Factor Authentication (MFA) Setup</h1>

      <div className="mfa-container">
        <Card className="mfa-card">
          {step === 1 && (
            <div className="mfa-setup-step">
              <div className="step-icon">🔐</div>
              <h2>Enable MFA for Enhanced Security</h2>
              <p>
                Multi-factor authentication adds an extra layer of security to your account.
                You'll need to enter a code from your authenticator app each time you log in.
              </p>

              <div className="mfa-benefits">
                <h3>Benefits of MFA:</h3>
                <ul>
                  <li>Protects against unauthorized access</li>
                  <li>Requires something you know (password) and something you have (phone)</li>
                  <li>Industry standard security practice</li>
                  <li>Easy to set up with authenticator apps</li>
                </ul>
              </div>

              <div className="step-actions">
                <Button variant="primary" onClick={setupMFA}>
                  Set Up MFA
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="mfa-verify-step">
              <div className="step-icon">📱</div>
              <h2>Scan QR Code & Enter Code</h2>
              <p>
                1. Install an authenticator app (Google Authenticator, Authy, Microsoft Authenticator)
                <br />
                2. Scan the QR code below with your app
                <br />
                3. Enter the 6-digit code from your app
              </p>

              {qrCodeUrl && (
                <div className="qr-code-container">
                  <img src={qrCodeUrl} alt="MFA QR Code" className="qr-code" />
                  <p className="qr-help">
                    Can't scan? Enter this code manually: <code>{secret}</code>
                  </p>
                </div>
              )}

              <div className="verification-form">
                <Input
                  label="Verification Code"
                  type="text"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  maxLength="6"
                />

                <div className="step-actions">
                  <Button variant="primary" onClick={verifyMFA}>
                    Verify & Enable MFA
                  </Button>
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    Back
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="mfa-enabled-step">
              <div className="step-icon">✅</div>
              <h2>MFA is Enabled</h2>
              <p>
                Your account is now protected with multi-factor authentication.
                You'll be prompted for a verification code each time you log in.
              </p>

              <div className="mfa-status">
                <div className="status-item">
                  <span className="status-label">MFA Status:</span>
                  <span className="status-value enabled">Enabled</span>
                </div>
                <div className="status-item">
                  <span className="status-label">Last Updated:</span>
                  <span className="status-value">{new Date().toLocaleDateString()}</span>
                </div>
              </div>

              <div className="mfa-info">
                <h3>Important:</h3>
                <ul>
                  <li>Keep your authenticator app secure</li>
                  <li>Save your backup codes in a safe place</li>
                  <li>If you lose access to your authenticator, contact admin for recovery</li>
                </ul>
              </div>

              <div className="step-actions">
                <Button variant="danger" onClick={disableMFA}>
                  Disable MFA
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card className="mfa-info-card">
          <h3>About Authenticator Apps</h3>
          <div className="app-list">
            <div className="app-item">
              <strong>Google Authenticator</strong>
              <p>Free app for Android and iOS</p>
            </div>
            <div className="app-item">
              <strong>Microsoft Authenticator</strong>
              <p>Free app with cloud backup</p>
            </div>
            <div className="app-item">
              <strong>Authy</strong>
              <p>Multi-device sync and backup</p>
            </div>
          </div>
        </Card>
      </div>

      <style jsx>{`
        .mfa-setup {
          padding: 20px;
          max-width: 800px;
          margin: 0 auto;
        }

        .mfa-container {
          display: flex;
          flex-direction: column;
          gap: 30px;
          margin-top: 20px;
        }

        .mfa-card, .mfa-info-card {
          padding: 30px;
        }

        .step-icon {
          font-size: 4rem;
          text-align: center;
          margin-bottom: 20px;
        }

        .mfa-setup-step h2,
        .mfa-verify-step h2,
        .mfa-enabled-step h2 {
          color: #2c3e50;
          text-align: center;
          margin-bottom: 15px;
        }

        .mfa-setup-step p,
        .mfa-verify-step p {
          text-align: center;
          color: #666;
          line-height: 1.6;
          margin-bottom: 20px;
        }

        .mfa-benefits {
          background-color: #f8f9fa;
          padding: 20px;
          border-radius: 8px;
          margin: 20px 0;
        }

        .mfa-benefits h3 {
          margin: 0 0 10px 0;
          color: #2c3e50;
        }

        .mfa-benefits ul {
          margin: 0;
          padding-left: 20px;
        }

        .mfa-benefits li {
          margin-bottom: 5px;
          color: #555;
        }

        .qr-code-container {
          text-align: center;
          margin: 30px 0;
        }

        .qr-code {
          width: 200px;
          height: 200px;
          border: 2px solid #ddd;
          border-radius: 8px;
        }

        .qr-help {
          margin-top: 15px;
          font-size: 0.9rem;
          color: #666;
        }

        .qr-help code {
          background-color: #f8f9fa;
          padding: 2px 6px;
          border-radius: 3px;
          font-family: monospace;
        }

        .verification-form {
          max-width: 300px;
          margin: 0 auto;
        }

        .mfa-status {
          background-color: #f8f9fa;
          padding: 20px;
          border-radius: 8px;
          margin: 20px 0;
        }

        .status-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
        }

        .status-item:last-child {
          margin-bottom: 0;
        }

        .status-label {
          font-weight: 500;
          color: #2c3e50;
        }

        .status-value.enabled {
          color: #27ae60;
          font-weight: bold;
        }

        .mfa-info {
          background-color: #fff3cd;
          border: 1px solid #ffeaa7;
          padding: 20px;
          border-radius: 8px;
          margin: 20px 0;
        }

        .mfa-info h3 {
          margin: 0 0 10px 0;
          color: #856404;
        }

        .mfa-info ul {
          margin: 0;
          padding-left: 20px;
          color: #856404;
        }

        .mfa-info li {
          margin-bottom: 5px;
        }

        .step-actions {
          display: flex;
          gap: 15px;
          justify-content: center;
          margin-top: 30px;
          flex-wrap: wrap;
        }

        .mfa-info-card h3 {
          color: #2c3e50;
          margin-bottom: 20px;
        }

        .app-list {
          display: flex;
          flex-direction: column;
          gap: 15px;
        }

        .app-item {
          padding: 15px;
          border: 1px solid #ddd;
          border-radius: 8px;
          background-color: #f9f9f9;
        }

        .app-item strong {
          color: #2c3e50;
          display: block;
          margin-bottom: 5px;
        }

        .app-item p {
          margin: 0;
          color: #666;
          font-size: 0.9rem;
        }

        @media (max-width: 768px) {
          .step-actions {
            flex-direction: column;
          }

          .status-item {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }

          .verification-form {
            max-width: 100%;
          }
        }
      `}</style>
    </div>
  );
};

export default GNMFASetup;
