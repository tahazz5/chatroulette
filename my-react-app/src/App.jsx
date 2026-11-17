import AuthApp from './component/AuthApp';
import { AuthProvider } from './component/AuthProvider';

export default function App() {
  return (
    <AuthProvider>
      <AuthApp />
    </AuthProvider>
  );
}
