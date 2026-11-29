import React, { useEffect } from 'react';
import { Navigate } from 'react-router-dom';

function getTokenPayload(token) {
    try {
        const payload = token.split('.')[1];
        if (!payload) return null;
        const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(base64));
    } catch {
        return null;
    }
}

export function getAuthenticatedRole() {
    const token = localStorage.getItem('fc_token');
    const payload = token ? getTokenPayload(token) : null;
    return typeof payload?.role === 'string'
        ? payload.role.toLowerCase()
        : localStorage.getItem('fc_role');
}

function ExpiredSessionRedirect({ role }) {
    useEffect(() => {
        localStorage.removeItem('fc_auth');
        localStorage.removeItem('fc_role');
        localStorage.removeItem('fc_token');
    }, []);

    return <Navigate to={`/login?role=${encodeURIComponent(role || 'farmer')}`} replace />;
}

export default function ProtectedRoute({ children, role }) {
    const token = localStorage.getItem('fc_token');
    const payload = token ? getTokenPayload(token) : null;
    const currentRole = getAuthenticatedRole();

    if (!token) {
        return <Navigate to="/role-selection" replace />;
    }

    if (Number.isFinite(payload?.exp) && payload.exp * 1000 <= Date.now()) {
        return <ExpiredSessionRedirect role={currentRole} />;
    }

    if (role && currentRole !== role) {
        return <Navigate to="/role-selection" replace />;
    }

    return children;
}
