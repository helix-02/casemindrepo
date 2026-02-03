import React, { useState, useEffect, useRef } from 'react';
import { X, Key, ExternalLink, ShieldCheck, Eye, EyeOff, Smartphone, Loader2, CheckCircle2 } from 'lucide-react';
import { 
  RecaptchaVerifier, 
  multiFactor, 
  PhoneAuthProvider, 
  PhoneMultiFactorGenerator 
} from 'firebase/auth';
import { auth } from '../firebase';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

declare global {
  interface Window {
    recaptchaVerifier: any;
  }
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [apiKey, setApiKey] = useState('');
  const [isVisible, setIsVisible] = useState(false);
  
  // 2FA State
  const [isEnrolling2FA, setIsEnrolling2FA] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [step, setStep] = useState<'init' | 'code' | 'success'>('init');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const recaptchaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      const storedKey = localStorage.getItem('case_mind_api_key');
      if (storedKey) setApiKey(storedKey);
    }
  }, [isOpen]);

  // Clean up reCaptcha when closing or switching modes
  useEffect(() => {
    return () => {
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        window.recaptchaVerifier = null;
      }
    };
  }, [isOpen]);

  const handleSave = () => {
    if (apiKey.trim()) {
      localStorage.setItem('case_mind_api_key', apiKey.trim());
    } else {
      localStorage.removeItem('case_mind_api_key');
    }
    onClose();
  };

  const start2FAEnrollment = async () => {
    setLoading(true);
    setError('');
    
    try {
      if (!window.recaptchaVerifier) {
        window.recaptchaVerifier = new RecaptchaVerifier(auth, recaptchaRef.current!, {
          'size': 'invisible',
        });
      }

      const session = await multiFactor(auth.currentUser!).getSession();
      const phoneOptions = {
        phoneNumber,
        session
      };

      const phoneAuthProvider = new PhoneAuthProvider(auth);
      const vId = await phoneAuthProvider.verifyPhoneNumber(phoneOptions, window.recaptchaVerifier);
      
      setVerificationId(vId);
      setStep('code');
    } catch (err: any) {
      setError(err.message);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const confirm2FA = async () => {
    setLoading(true);
    setError('');
    try {
      const cred = PhoneAuthProvider.credential(verificationId, verificationCode);
      const multiFactorAssertion = PhoneMultiFactorGenerator.assertion(cred);
      
      await multiFactor(auth.currentUser!).enroll(multiFactorAssertion, "Phone Number");
      setStep('success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
            <ShieldCheck size={20} />
            <h2 className="font-bold text-lg">Security Settings</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          
          {/* Section: API Key */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Google Gemini API Key
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Stored locally. Used for AI Investigation features.
            </p>
            
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Key size={16} />
              </div>
              <input
                type={isVisible ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full pl-10 pr-10 py-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-mono"
              />
              <button 
                onClick={() => setIsVisible(!isVisible)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            
            <div className="mt-2 text-xs flex justify-end">
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1">
                Get API Key <ExternalLink size={10} />
              </a>
            </div>
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Section: 2FA */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Smartphone size={18} className="text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300">Two-Factor Authentication</h3>
            </div>
            
            {!isEnrolling2FA ? (
               <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
                 <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                   Secure your account by requiring a code from your phone when logging in.
                 </p>
                 <button 
                   onClick={() => setIsEnrolling2FA(true)}
                   className="text-sm px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                 >
                   Set up 2FA
                 </button>
               </div>
            ) : (
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
                {step === 'init' && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">Enter your phone number</p>
                    <input 
                       type="tel" 
                       placeholder="+1 555-0199" 
                       className="w-full p-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                       value={phoneNumber}
                       onChange={(e) => setPhoneNumber(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setIsEnrolling2FA(false)} className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700">Cancel</button>
                      <button 
                        onClick={start2FAEnrollment} 
                        disabled={loading || !phoneNumber}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1"
                      >
                        {loading && <Loader2 className="animate-spin" size={12} />} Send Code
                      </button>
                    </div>
                  </div>
                )}

                {step === 'code' && (
                  <div className="space-y-3 animate-in fade-in slide-in-from-right-4">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">Enter Verification Code</p>
                    <input 
                       type="text" 
                       placeholder="123456" 
                       className="w-full p-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none tracking-widest text-center"
                       value={verificationCode}
                       onChange={(e) => setVerificationCode(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setStep('init')} className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700">Back</button>
                      <button 
                        onClick={confirm2FA} 
                        disabled={loading || !verificationCode}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1"
                      >
                        {loading && <Loader2 className="animate-spin" size={12} />} Verify & Enable
                      </button>
                    </div>
                  </div>
                )}

                {step === 'success' && (
                  <div className="flex flex-col items-center justify-center py-4 animate-in zoom-in">
                    <CheckCircle2 size={32} className="text-emerald-500 mb-2" />
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">2FA Enabled Successfully!</p>
                    <button onClick={() => { setIsEnrolling2FA(false); setStep('init'); }} className="mt-4 text-xs text-indigo-500 hover:underline">Done</button>
                  </div>
                )}
                
                {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
                <div ref={recaptchaRef}></div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button 
            onClick={handleSave}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-lg shadow-indigo-500/20 transition-all active:scale-95"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};