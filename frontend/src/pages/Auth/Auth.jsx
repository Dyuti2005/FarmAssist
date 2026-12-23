import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { Mic, Eye, EyeOff, ArrowLeft, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLanguage } from '../../context/LanguageContext';
import VoiceGuidedInput from '../../components/common/VoiceGuidedInput';
import { VoiceFieldButtons, VoiceFieldBanner, useVoiceField } from '../../components/common/VoiceMicButton';
import {
    parseSpokenPhoneNumber,
    validatePersonName,
    validateLocationText
} from '../../services/voice/speechService';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { signInWithGoogle } from '../../services/firebaseAuth.js';

// --- INLINE SVGs FOR LOGIN/REGISTER REDESIGN ---
const FarmerLandscapeSVG = () => (
    <svg width="100%" height="100%" viewBox="0 0 500 140" preserveAspectRatio="none" style={{ display: 'block' }}>
        <rect width="500" height="140" fill="var(--color-green-very-light)" />
        {/* Sun/Cloud */}
        <circle cx="430" cy="35" r="20" fill="var(--color-white)" opacity="0.7" />
        {/* Background Hills */}
        <path d="M0,70 Q125,30 250,70 T500,50 L500,140 L0,140 Z" fill="#C7E9C0" />
        {/* Mid Hills */}
        <path d="M-50,90 Q125,60 300,100 T550,80 L550,140 L-50,140 Z" fill="#A1D99B" />
        {/* Front Field */}
        <path d="M-20,110 Q160,85 350,120 T520,105 L520,140 L-20,140 Z" fill="#74C476" />

        {/* Trees */}
        <circle cx="70" cy="85" r="14" fill="#238B45" />
        <rect x="68" y="97" width="4" height="12" fill="#005A32" />
        <circle cx="90" cy="95" r="10" fill="#41AB5D" />

        {/* Tractor Silhouette */}
        <g transform="translate(180, 105) scale(0.65)" fill="#005A32">
            <rect x="10" y="10" width="25" height="15" rx="3" />
            <rect x="25" y="0" width="10" height="12" />
            {/* Outline Cabin */}
            <path d="M5,-12 L20,-12 M6,-12 L6,10 M18,-12 L18,10" stroke="#005A32" strokeWidth="2" fill="none" />
            {/* Wheels */}
            <circle cx="10" cy="25" r="8" fill="#238B45" />
            <circle cx="10" cy="25" r="4" fill="#E5F5E0" />

            <circle cx="32" cy="27" r="5" fill="#238B45" />
            <circle cx="32" cy="27" r="2" fill="#E5F5E0" />
            {/* Exhaust */}
            <rect x="29" y="-5" width="2" height="10" />
        </g>

        {/* Farm House */}
        <rect x="380" y="95" width="28" height="18" fill="var(--color-white)" />
        <polygon points="375,95 394,80 413,95" fill="#005A32" />
        <rect x="385" y="102" width="6" height="11" fill="#41AB5D" />
    </svg>
);

const BuyerLandscapeSVG = () => (
    <svg width="100%" height="100%" viewBox="0 0 500 140" preserveAspectRatio="none" style={{ display: 'block' }}>
        <rect width="500" height="140" fill="var(--color-green-very-light)" />
        {/* Background Hills */}
        <path d="M0,65 Q150,95 310,65 T500,85 L500,140 L0,140 Z" fill="#C7E9C0" />
        {/* Mid Hills */}
        <path d="M-20,105 Q180,65 370,105 T550,95 L550,140 L-20,140 Z" fill="#A1D99B" />
        {/* Front Field */}
        <path d="M-10,125 Q180,85 330,125 T520,110 L520,140 L-10,140 Z" fill="#74C476" />
        {/* Market Cart */}
        <rect x="300" y="95" width="46" height="22" fill="var(--color-white)" rx="3" />
        <polygon points="295,95 323,78 351,95" fill="#238B45" />
        <circle cx="310" cy="118" r="6" fill="#005A32" />
        <circle cx="336" cy="118" r="6" fill="#005A32" />
        <circle cx="305" cy="88" r="4" fill="var(--color-green-very-light)" />
        <circle cx="316" cy="88" r="4" fill="var(--color-green-very-light)" />
        <circle cx="327" cy="88" r="4" fill="var(--color-green-very-light)" />
        <circle cx="338" cy="88" r="4" fill="var(--color-green-very-light)" />
        {/* Trees */}
        <circle cx="100" cy="92" r="16" fill="#41AB5D" />
        <rect x="97" y="106" width="6" height="14" fill="#005A32" />
    </svg>
);

const BottomWaveDecor = () => (
    <div style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '15vh', pointerEvents: 'none', zIndex: 0 }}>
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
            <path d="M0,150 Q250,80 500,150 T1000,100 L1000,200 L0,200 Z" fill="var(--color-green-very-light)" opacity="0.6" />
            <path d="M0,180 Q300,110 600,180 T1000,130 L1000,200 L0,200 Z" fill="var(--color-green-light)" opacity="0.4" />
            <g opacity="0.1" transform="translate(850, 80) scale(1.5)">
                <path d="M10,90 Q40,60 90,10 Q70,40 10,90 Z" fill="var(--color-green-deep)" />
                <path d="M10,90 Q30,70 50,50 Q40,70 10,90 Z" fill="var(--color-green-deep)" />
            </g>
        </svg>
    </div>
);
const EMPTY_FORM_DATA = { mobile: '', password: '', name: '', location: '' };

const InputWrapper = ({ label, field, inputId, inputName, placeholder, isPassword = false, voiceType = null, requireVoiceConfirm = false, onVoiceConfirmChange = null, value, onChange, onFieldError, error }) => {
    const [isFocused, setIsFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const voice = useVoiceField({
        fieldType: voiceType || 'text',
        value,
        onApplyValue: (val) => onChange(field, val),
        onFieldError: (msg) => onFieldError && onFieldError(field, msg),
        requireConfirmation: requireVoiceConfirm,
        onConfirmationChange: (pending) => onVoiceConfirmChange && onVoiceConfirmChange(field, pending)
    });

    useEffect(() => {
        setShowPassword(false);
        setIsFocused(false);
    }, [inputId]);

    const rightControlsPadding = voiceType && isPassword ? 108 : (voiceType ? 76 : (isPassword ? 48 : 14));

    return (
        <div style={{ marginBottom: '20px' }}>
            <label htmlFor={inputId} style={{ display: 'block', marginBottom: '8px', color: 'var(--color-green-dark)', fontWeight: 700, fontSize: '0.9rem' }}>
                {label}
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                    id={inputId}
                    name={inputName}
                    type={isPassword && !showPassword ? "password" : (voiceType === 'phone' ? "tel" : "text")}
                    inputMode={voiceType === 'phone' ? "numeric" : "text"}
                    autoComplete={isPassword ? "new-password" : "off"}
                    aria-autocomplete="none"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    placeholder={placeholder}
                    value={value}
                    onChange={(e) => {
                        if (voiceType) voice.clearPendingConfirmation();
                        onChange(field, e.target.value);
                    }}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    style={{
                        width: '100%',
                        padding: `14px ${rightControlsPadding}px 14px 14px`,
                        borderRadius: '12px',
                        border: `2px solid ${error ? '#D32F2F' : (isFocused ? 'var(--color-green-primary)' : 'var(--color-green-light)')}`,
                        backgroundColor: 'var(--color-white)',
                        fontSize: '1rem',
                        color: 'var(--color-green-deep)',
                        outline: 'none',
                        transition: 'border-color 0.3s ease',
                        boxSizing: 'border-box'
                    }}
                />
                {(voiceType || isPassword) && (
                    <div style={{ position: 'absolute', right: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {voiceType && (
                            <VoiceFieldButtons
                                isListening={voice.isListening}
                                value={value}
                                pendingReview={voice.pendingReview}
                                fieldType={voiceType}
                                onToggleListening={voice.toggleListening}
                                onReadBack={voice.readBack}
                            />
                        )}
                        {isPassword && (
                            <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ padding: '6px', color: 'var(--color-green-primary)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                            </button>
                        )}
                    </div>
                )}
            </div>
            {voiceType && (
                <VoiceFieldBanner
                    isListening={voice.isListening}
                    status={voice.status}
                    liveText={voice.liveText}
                    error={voice.error}
                    pendingReview={voice.pendingReview}
                    needsConfirmation={voice.needsConfirmation}
                    onConfirm={voice.confirmRecognised}
                    onRetry={voice.toggleListening}
                    onApplySuggestedName={voice.applySuggestedName}
                    onDismiss={voice.dismissFeedback}
                />
            )}
            {error && (
                <div style={{ color: '#D32F2F', fontSize: '0.85rem', marginTop: '6px', fontWeight: 600 }}>{error}</div>
            )}
        </div>
    );
};

export default function Auth({ defaultView = "login" }) {
    const { lang, setLang, t } = useLanguage();
    const [view, setView] = useState(defaultView);
    const navigate = useNavigate();
    const routeLocation = useLocation();

    const [searchParams] = useSearchParams();
    const roleParam = (searchParams.get('role') || 'farmer').toLowerCase();
    const role = roleParam === 'buyer' ? 'buyer' : 'farmer';

    // Form State (always initialized completely empty)
    const [formData, setFormData] = useState(EMPTY_FORM_DATA);
    const [errors, setErrors] = useState({});
    const [unconfirmedVoice, setUnconfirmedVoice] = useState({});
    const [voiceWizardVisible, setVoiceWizardVisible] = useState(false);
    const [apiNotice, setApiNotice] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [pendingGoogleUser, setPendingGoogleUser] = useState(null);
    const [googleRolePrompt, setGoogleRolePrompt] = useState(false);
    const [googleLinkPrompt, setGoogleLinkPrompt] = useState(false);
    const hasSelectedRole = ['farmer', 'buyer'].includes((searchParams.get('role') || '').toLowerCase());

    // Clear stale form values whenever opening Auth or switching between Farmer/Buyer or routes
    useEffect(() => {
        setView(defaultView);
        setFormData(EMPTY_FORM_DATA);
        setErrors({});
        setUnconfirmedVoice({});
        setApiNotice(null);
        setVoiceWizardVisible(false);
        setPendingGoogleUser(null);
        setGoogleRolePrompt(false);
        setGoogleLinkPrompt(false);
    }, [defaultView, role, routeLocation.key]);

    const switchView = (nextView) => {
        setView(nextView);
        setFormData(EMPTY_FORM_DATA);
        setErrors({});
        setUnconfirmedVoice({});
        setApiNotice(null);
        setVoiceWizardVisible(false);
        setPendingGoogleUser(null);
        setGoogleRolePrompt(false);
        setGoogleLinkPrompt(false);
    };

    const handleValidation = () => {
        let newErrors = {};
        const phoneCheck = parseSpokenPhoneNumber(formData.mobile);
        if (!formData.mobile.trim()) {
            newErrors.mobile = t('err_mobile_req');
        } else if (!phoneCheck.isValid) {
            newErrors.mobile = phoneCheck.reason === 'too_many_digits'
                ? (t('err_mobile_too_many') || t('err_mobile_invalid'))
                : phoneCheck.reason === 'invalid_prefix'
                    ? (t('err_mobile_prefix') || t('err_mobile_invalid'))
                    : t('err_mobile_invalid');
        }

        if (!formData.password) newErrors.password = t('err_pwd_req');
        if (view === 'register') {
            if (!formData.name.trim()) {
                newErrors.name = t('err_name_req');
            } else if (!validatePersonName(formData.name).isValid) {
                newErrors.name = t('err_name_invalid') || t('err_name_req');
            }
            if (!formData.location.trim()) {
                newErrors.location = t('err_loc_req');
            } else if (!validateLocationText(formData.location).isValid) {
                newErrors.location = t('err_loc_req');
            }
        }
        setErrors(newErrors);
        return { isValid: Object.keys(newErrors).length === 0, normalizedPhone: phoneCheck.normalizedPhone };
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setApiNotice(null);
        if (unconfirmedVoice.mobile || unconfirmedVoice.password) {
            setApiNotice({
                type: 'warning',
                messageKey: 'confirm_voice_before_login',
                message: t('confirm_voice_before_login') || 'Please confirm the recognised mobile number and password before logging in.'
            });
            return;
        }
        const validation = handleValidation();
        if (!validation.isValid) return;

        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: validation.normalizedPhone, password: formData.password })
            });
            const data = await res.json();

            if (res.ok) {
                const authenticatedRole = data.role?.toLowerCase();
                if (!data.token || !['buyer', 'farmer'].includes(authenticatedRole)) {
                    throw new Error(t('invalid_login_session') || 'Login response did not include a valid session.');
                }
                localStorage.setItem('fc_auth', 'true');
                localStorage.setItem('fc_token', data.token);
                localStorage.setItem('fc_role', authenticatedRole);
                navigate(authenticatedRole === 'buyer' ? '/buyer-dashboard' : '/dashboard', { replace: true });
            } else {
                setApiNotice({ type: 'error', message: data.message || t('login_failed') || 'Login failed' });
            }
        } catch (err) {
            setApiNotice({ type: 'error', message: err.message || t('server_connect_error') || 'Unable to connect to server' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const completeGoogleLogin = async (firebaseUser, selectedRole, existingCredentials) => {
        const idToken = await firebaseUser.getIdToken();
        const requestBody = {
            idToken,
            role: selectedRole,
            language: lang
        };
        if (existingCredentials) {
            requestBody.phone = existingCredentials.phone;
            requestBody.password = existingCredentials.password;
        }
        const response = await fetch(`${API_BASE_URL}/api/auth/google`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });
        const data = await response.json();

        if (response.status === 409 && data.code === 'ROLE_REQUIRED') {
            setPendingGoogleUser(firebaseUser);
            setGoogleRolePrompt(true);
            return;
        }
        if (response.status === 409 && data.code === 'ACCOUNT_LINK_REQUIRED') {
            setPendingGoogleUser(firebaseUser);
            setGoogleLinkPrompt(true);
            setApiNotice({ type: 'info', message: data.message });
            return;
        }
        if (!response.ok) {
            throw new Error(data.message || 'Google sign-in failed');
        }

        const authenticatedRole = data.role?.toLowerCase();
        if (!data.token || !['buyer', 'farmer'].includes(authenticatedRole)) {
            throw new Error('Google sign-in response did not include a valid session.');
        }
        localStorage.setItem('fc_auth', 'true');
        localStorage.setItem('fc_token', data.token);
        localStorage.setItem('fc_role', authenticatedRole);
        navigate(authenticatedRole === 'buyer' ? '/buyer-dashboard' : '/dashboard', { replace: true });
    };

    const handleGoogleLogin = async () => {
        if (isSubmitting) return;
        setApiNotice(null);
        setGoogleRolePrompt(false);
        setGoogleLinkPrompt(false);
        setPendingGoogleUser(null);
        setIsSubmitting(true);
        try {
            const credential = await signInWithGoogle();
            await completeGoogleLogin(credential.user, hasSelectedRole ? role.toUpperCase() : undefined);
        } catch (error) {
            const message = error.code === 'auth/popup-closed-by-user'
                ? 'Google sign-in was cancelled.'
                : error.code === 'auth/account-exists-with-different-credential'
                    ? 'An account with this email uses another sign-in method. Sign in with that method first.'
                    : error.message || 'Google sign-in failed';
            setApiNotice({ type: 'error', message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGoogleRoleSelect = async (selectedRole) => {
        if (!pendingGoogleUser || isSubmitting) return;
        setIsSubmitting(true);
        setApiNotice(null);
        try {
            await completeGoogleLogin(pendingGoogleUser, selectedRole);
        } catch (error) {
            setApiNotice({ type: 'error', message: error.message || 'Google sign-in failed' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGoogleAccountLink = async () => {
        if (!pendingGoogleUser || isSubmitting) return;
        const validation = handleValidation();
        if (!validation.isValid) return;
        if (unconfirmedVoice.mobile || unconfirmedVoice.password) {
            setApiNotice({
                type: 'warning',
                message: 'Confirm the recognized phone number and password before linking accounts.'
            });
            return;
        }

        setIsSubmitting(true);
        setApiNotice(null);
        try {
            await completeGoogleLogin(
                pendingGoogleUser,
                hasSelectedRole ? role.toUpperCase() : undefined,
                { phone: validation.normalizedPhone, password: formData.password }
            );
        } catch (error) {
            setApiNotice({ type: 'error', message: error.message || 'Unable to verify the existing account' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setApiNotice(null);
        const validation = handleValidation();
        if (!validation.isValid) return;

        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: validatePersonName(formData.name).cleaned,
                    phone: validation.normalizedPhone,
                    password: formData.password,
                    role: role.toUpperCase(),
                    language: lang,
                    location: validateLocationText(formData.location).cleaned
                })
            });
            const data = await res.json();

            if (res.ok) {
                setView('login');
                setFormData(EMPTY_FORM_DATA);
                setErrors({});
                setApiNotice({ type: 'success', messageKey: 'registration_success', message: t('registration_success') || 'Registration successful! Please log in.' });
            } else {
                setApiNotice({ type: 'error', message: data.message || t('registration_failed') || 'Registration failed' });
            }
        } catch (err) {
            setApiNotice({ type: 'error', message: err.message || t('server_connect_error') || 'Unable to connect to server' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const updateForm = (field, val) => {
        let cleanVal = typeof val === 'string' ? val : "";
        if (field === 'mobile') {
            cleanVal = cleanVal.replace(/\D/g, '');
        } else if (field !== 'password') {
            cleanVal = cleanVal.trimStart();
        }
        setFormData(prev => ({ ...prev, [field]: cleanVal }));
        if (errors[field]) setErrors(prev => ({ ...prev, [field]: null }));
    };

    const handleVoiceConfirmChange = (field, pending) => {
        setUnconfirmedVoice((prev) => ({ ...prev, [field]: Boolean(pending) }));
    };

    const setFieldError = (field, msg) => {
        setErrors(prev => ({ ...prev, [field]: msg }));
    };

    const voiceSteps = view === 'login'
        ? [
            { promptKey: 'tts_ask_mobile', fieldType: 'phone', onFill: (val) => updateForm('mobile', val) }
        ]
        : [
            { promptKey: 'tts_ask_name', fieldType: 'name', onFill: (val) => updateForm('name', val) },
            { promptKey: 'tts_ask_mobile', fieldType: 'phone', onFill: (val) => updateForm('mobile', val) },
            { promptKey: 'tts_ask_location', fieldType: 'location', onFill: (val) => updateForm('location', val) }
        ];

    return (
        <div style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg-lightest)', position: 'relative', overflowX: 'hidden' }}>

            {/* Global Top Nav for Auth */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px', position: 'relative', zIndex: 20 }}>
                <Link to="/role-selection" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', fontWeight: 600 }}>
                    <ArrowLeft size={20} />
                    {t('change_role')}
                </Link>
                <div style={{ backgroundColor: 'var(--color-green-very-light)', borderRadius: '24px', display: 'flex', overflow: 'hidden', padding: '4px' }}>
                    {[{ id: 'en', label: 'English' }, { id: 'kn', label: 'ಕನ್ನಡ' }, { id: 'hi', label: 'हिन्दी' }].map(l => (
                        <button key={l.id} onClick={() => setLang(l.id)} type="button" style={{ padding: '8px 16px', borderRadius: '20px', backgroundColor: lang === l.id ? 'var(--color-white)' : 'transparent', color: lang === l.id ? 'var(--color-green-deep)' : 'var(--color-green-dark)', fontWeight: lang === l.id ? 700 : 500, fontSize: '0.9rem', border: 'none', cursor: 'pointer', boxShadow: lang === l.id ? '0 2px 8px rgba(0,0,0,0.05)' : 'none' }}>
                            {l.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* UNIFIED COMPACT AUTH LAYOUT */}
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} style={{ width: '100%', maxWidth: '540px', margin: '0 auto', padding: '0 24px 60px', position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

                {/* Header text changes based on view and role */}
                <div style={{ textAlign: 'center', marginBottom: '16px' }}>
                    <h1 style={{ color: 'var(--color-green-deep)', fontSize: '1.9rem', fontWeight: 900, marginBottom: '8px', letterSpacing: '0.5px' }}>
                        {view === 'login' ? (role === 'farmer' ? t('welcome_back') : t('buyer_login')) : (role === 'farmer' ? t('create_profile_title') : t('buyer_new'))}
                    </h1>
                    <p style={{ color: 'var(--color-green-dark)', fontSize: '1rem', fontWeight: 500 }}>
                        {role === 'farmer'
                            ? (view === 'login' ? t('back_to_farm') : t('setup_digital_profile'))
                            : (view === 'login' ? t('find_fresh_produce') : t('find_fresh_produce'))}
                    </p>
                </div>

                {/* Agricultural Landscape Banner */}
                <div style={{ width: '100%', height: '140px', borderRadius: '24px', overflow: 'hidden', marginBottom: '24px', position: 'relative', boxShadow: '0 8px 24px rgba(0,0,0,0.04)', border: '1px solid var(--color-green-very-light)' }}>
                    {role === 'farmer' ? <FarmerLandscapeSVG /> : <BuyerLandscapeSVG />}
                </div>

                {/* Narrow Tabs */}
                <div style={{ display: 'flex', width: '100%', borderBottom: '2px solid var(--color-green-very-light)', marginBottom: '32px' }}>
                    <button onClick={() => switchView('login')} style={{ flex: 1, padding: '12px', fontSize: '1rem', background: 'transparent', cursor: 'pointer', fontWeight: view === 'login' ? 700 : 600, border: 'none', borderBottom: view === 'login' ? '3px solid var(--color-green-primary)' : 'none', color: view === 'login' ? 'var(--color-green-deep)' : 'var(--color-green-medium)' }} type="button">
                        {role === 'farmer' ? t('farmer_login') : t('buyer_login')}
                    </button>
                    <button onClick={() => switchView('register')} style={{ flex: 1, padding: '12px', fontSize: '1rem', background: 'transparent', cursor: 'pointer', fontWeight: view === 'register' ? 700 : 600, border: 'none', borderBottom: view === 'register' ? '3px solid var(--color-green-primary)' : 'none', color: view === 'register' ? 'var(--color-green-deep)' : 'var(--color-green-medium)' }} type="button">
                        {role === 'farmer' ? t('new_farmer') : t('buyer_new')}
                    </button>
                </div>

                <form key={`${role}-${view}`} onSubmit={view === 'login' ? handleLogin : handleRegister} autoComplete="off" style={{ width: '100%' }}>

                    {view === 'register' && (
                        <InputWrapper inputId={`fc-${role}-${view}-name`} inputName={`fc_${role}_${view}_name`} label={role === 'farmer' ? t('farmer_name') : (t('buyer_name') || 'Buyer Name')} field="name" voiceType="name" placeholder={t('enter_name')} value={formData.name} onChange={updateForm} onFieldError={setFieldError} error={errors.name} />
                    )}

                    <InputWrapper inputId={`fc-${role}-${view}-mobile`} inputName={`fc_${role}_${view}_mobile`} label={t('mobile_number')} field="mobile" voiceType="phone" requireVoiceConfirm={view === 'login'} onVoiceConfirmChange={handleVoiceConfirmChange} placeholder={t('enter_mobile')} value={formData.mobile} onChange={updateForm} onFieldError={setFieldError} error={errors.mobile} />

                    {view === 'register' && (
                        <InputWrapper inputId={`fc-${role}-${view}-location`} inputName={`fc_${role}_${view}_location`} label={t('location')} field="location" voiceType="location" placeholder={t('enter_location')} value={formData.location} onChange={updateForm} onFieldError={setFieldError} error={errors.location} />
                    )}

                    {view === 'login' ? (
                        <InputWrapper inputId={`fc-${role}-login-password`} inputName={`fc_${role}_login_password`} label={t('password')} field="password" placeholder={t('enter_login_password')} isPassword={true} value={formData.password} onChange={updateForm} error={errors.password} />
                    ) : (
                        <InputWrapper inputId={`fc-${role}-register-password`} inputName={`fc_${role}_register_password`} label={t('password')} field="password" placeholder={t('enter_password')} isPassword={true} value={formData.password} onChange={updateForm} error={errors.password} />
                    )}

                    {view === 'login' && (
                        <div style={{ textAlign: 'right', marginBottom: '24px' }}>
                            <button type="button" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-green-primary)', fontWeight: 600, fontSize: '0.95rem' }}>{t('forgot_password')}</button>
                        </div>
                    )}

                    {/* Data Security Banner for Registration */}
                    {view === 'register' && (
                        <div style={{ padding: '12px 16px', backgroundColor: 'var(--color-green-very-light)', borderRadius: '12px', marginBottom: '24px', display: 'flex', gap: '12px', alignItems: 'center', border: '1px solid var(--color-green-light)' }}>
                            <div style={{ flexShrink: 0, padding: '6px', backgroundColor: 'var(--color-white)', borderRadius: '50%', border: '1px solid var(--color-green-primary)' }}>
                                <ShieldCheck size={18} color="var(--color-green-primary)" />
                            </div>
                            <div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-green-deep)' }}>{t('data_secure_title') || 'Your Data is Secure'}</div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--color-green-dark)' }}>{t('data_secure_desc') || 'We protect your information and help you grow with technology.'}</div>
                            </div>
                        </div>
                    )}

                    {apiNotice && (
                        <div role={apiNotice.type === 'error' ? 'alert' : 'status'} style={{
                            color: apiNotice.type === 'success' ? '#2E7D32' : apiNotice.type === 'warning' ? '#8A5A00' : apiNotice.type === 'info' ? '#155A8A' : '#D32F2F',
                            backgroundColor: apiNotice.type === 'success' ? '#E8F5E9' : apiNotice.type === 'warning' ? '#FFF8E1' : apiNotice.type === 'info' ? '#E3F2FD' : '#FFEBEE',
                            padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '0.9rem', fontWeight: 600, textAlign: 'center'
                        }}>
                            {apiNotice.messageKey ? (t(apiNotice.messageKey) || apiNotice.message) : apiNotice.message}
                        </div>
                    )}

                    <motion.button disabled={isSubmitting} whileHover={{ scale: isSubmitting ? 1 : 1.01, boxShadow: '0 6px 16px rgba(0, 90, 50, 0.25)' }} whileTap={{ scale: 0.99 }} type="submit" style={{ width: '100%', padding: '18px', borderRadius: '14px', border: 'none', cursor: isSubmitting ? 'not-allowed' : 'pointer', opacity: isSubmitting ? 0.75 : 1, backgroundColor: 'var(--color-green-deep)', color: 'var(--color-white)', fontSize: '1.1rem', fontWeight: 700, transition: 'all 0.2s' }}>
                        {view === 'login' ? t('login_btn') : (role === 'farmer' ? t('create_profile_btn') : t('buyer_new'))}
                    </motion.button>
                </form>

                {view === 'login' && (
                    <div style={{ width: '100%', marginTop: '12px' }}>
                        <button
                            type="button"
                            onClick={handleGoogleLogin}
                            disabled={isSubmitting}
                            style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', backgroundColor: 'var(--color-white)', padding: '15px', borderRadius: '14px', border: '2px solid var(--color-green-light)', cursor: isSubmitting ? 'not-allowed' : 'pointer', opacity: isSubmitting ? 0.7 : 1, color: 'var(--color-green-deep)', fontSize: '1rem', fontWeight: 700 }}
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" style={{ display: 'block', flexShrink: 0 }}>
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                            </svg>
                            Continue with Google
                        </button>
                        {googleRolePrompt && (
                            <div style={{ marginTop: '14px', textAlign: 'center' }}>
                                <div style={{ marginBottom: '10px', color: 'var(--color-green-dark)', fontWeight: 600 }}>
                                    Choose your account type to finish registration.
                                </div>
                                <div style={{ display: 'flex', gap: '12px' }}>
                                    {['FARMER', 'BUYER'].map((selectedRole) => (
                                        <button
                                            key={selectedRole}
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() => handleGoogleRoleSelect(selectedRole)}
                                            style={{ flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--color-green-primary)', backgroundColor: 'var(--color-white)', color: 'var(--color-green-deep)', fontWeight: 700, cursor: isSubmitting ? 'not-allowed' : 'pointer' }}
                                        >
                                            {selectedRole === 'FARMER' ? (t('farmer') || 'Farmer') : (t('buyer') || 'Buyer')}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        {googleLinkPrompt && (
                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={handleGoogleAccountLink}
                                style={{ width: '100%', marginTop: '12px', padding: '13px', borderRadius: '12px', border: '1px solid var(--color-green-primary)', backgroundColor: 'var(--color-green-very-light)', color: 'var(--color-green-deep)', fontWeight: 700, cursor: isSubmitting ? 'not-allowed' : 'pointer' }}
                            >
                                Verify existing account &amp; link Google
                            </button>
                        )}
                    </div>
                )}

                {/* Compact Voice Section with OR separator */}
                <div style={{ width: '100%', marginTop: '32px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px', color: 'var(--color-green-medium)' }}>
                        <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--color-green-light)' }}></div>
                        <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{t('or_divider') || 'OR'}</span>
                        <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--color-green-light)' }}></div>
                    </div>

                    <motion.button onClick={() => setVoiceWizardVisible(true)} whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="button" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', backgroundColor: 'var(--color-white)', padding: '16px', borderRadius: '16px', border: '2px solid var(--color-green-light)', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                        <Mic size={24} color="var(--color-green-primary)" />
                        <div style={{ textAlign: 'left' }}>
                            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--color-green-deep)' }}>{t('speak_instead')}</div>
                            <div style={{ color: 'var(--color-green-dark)', fontWeight: 500, fontSize: '0.85rem' }}>{t('tap_and_tell')}</div>
                        </div>
                    </motion.button>
                </div>
            </motion.div>

            {/* Subtle Bottom Wave Decorative Element applied globally now */}
            <BottomWaveDecor />

            {voiceWizardVisible && (
                <VoiceGuidedInput
                    steps={voiceSteps}
                    onComplete={() => setVoiceWizardVisible(false)}
                    onCancel={() => setVoiceWizardVisible(false)}
                />
            )}
        </div>
    );
}
