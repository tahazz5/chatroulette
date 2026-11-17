// components/AuthApp.js
import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import LoginForm from './LoginForm';
import RegisterForm from './RegisterForm';
import UserDashboard from './UserDashboard';
import MediaPreview from './MediaPreview';
import VideoChat from './VideoChat';
import LoadingSpinner from './LoadingSpinner';

const AuthApp = () => {
  const [preview, setPreview] = useState(false);
  const [chat, setChat] = useState(false);
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner message="Vérification de l'authentification..." />;
  }

  if (preview) return <MediaPreview onBack={() => setPreview(false)} />;

  if (user) {
    if (chat) return <VideoChat onBack={() => setChat(false)} />;
    return <UserDashboard onPreview={() => setPreview(true)} onChat={() => setChat(true)} />;
  }

  return <AuthForms onPreview={() => setPreview(true)} />;
};

function AuthForms({ onPreview }) {
  const [isLogin, setIsLogin] = useState(true);

  return (
    <div className="min-h-screen bg-linear-to-br from-purple-900 via-blue-900 to-indigo-900 flex flex-col gap-5 items-center justify-center p-4">
      {isLogin ? (
        <LoginForm onToggleForm={() => setIsLogin(false)} />
      ) : (
        <RegisterForm onToggleForm={() => setIsLogin(true)} />
      )}
      <button className="rounded-lg bg-violet-600 px-5 py-3 font-semibold" onClick={onPreview}>
        Tester la caméra en invité
      </button>
    </div>
  );
}

export default AuthApp;
