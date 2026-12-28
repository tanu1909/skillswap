import Notifications from './components/Notifications';
import AccountLink from './pages/AccountLink';
import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  Link,
  Outlet,
  useLocation,
} from 'react-router-dom';
import { CalendarDays, Compass, UserRound, Settings, LogOut } from 'lucide-react';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Browse from './pages/Browse';
import { useAuth } from './hooks/useAuth';
import Profile from './pages/Profile';
import ViewProfile from './pages/ViewProfile';
import Chat from './pages/Chat';
import VideoRoom from './pages/VideoRoom';
import { Avatar, Brand, Dialog } from './components/UI';

const navigation = [
  ['/dashboard', 'Dashboard', CalendarDays],
  ['/browse', 'Browse', Compass],
  ['/profile/view', 'My profile', UserRound],
  ['/profile', 'Settings', Settings],
];
function Shell() {
  const { user, logout } = useAuth(),
    [confirm, setConfirm] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById('content')?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside>
        <Link className="home" to="/dashboard">
          <Brand />
        </Link>
        <nav aria-label="Main">
          {navigation.map(([to, label, Icon]) => (
            <NavLink end key={to} to={to}>
              <Icon aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <Notifications key={user._id} />
          <Link to="/profile/view" aria-label="My profile">
            <Avatar person={user} />
            <strong>{user.name}</strong>
          </Link>
          <button
            className="quiet"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => setConfirm(true)}
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="page" id="content" tabIndex={-1}>
        <Outlet />
      </main>
      {confirm && (
        <Dialog title="Sign out of SkillSwap?" close={() => setConfirm(false)}>
          <div className="actions">
            <button onClick={() => setConfirm(false)}>Cancel</button>
            <button className="primary" onClick={logout}>
              Sign out
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
function Pages() {
  const { user } = useAuth(),
    { pathname } = useLocation();
  useEffect(() => {
    const names = { '/login': 'Sign in', '/register': 'Create account', '/chat': 'Messages' };
    document.title =
      (names[pathname] ||
        navigation.find((n) => n[0] === pathname)?.[1] ||
        (pathname.startsWith('/room/') ? 'Classroom' : 'Profile')) + ' · SkillSwap';
  }, [pathname]);
  return (
    <Routes>
      {['forgot', 'reset', 'verify'].map((action) => (
        <Route key={action} path={'/' + action} element={<AccountLink key={action} action={action} />} />
      ))}
      <Route element={user ? <Navigate to="/dashboard" replace /> : <Outlet />}>
        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={<Auth key="register" registerMode />} />
      </Route>
      <Route element={user ? <Outlet /> : <Navigate to="/login" replace />}>
        <Route element={<Shell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/browse" element={<Browse />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/view" element={<ViewProfile />} />
          <Route path="/users/:id" element={<ViewProfile />} />
          <Route path="/chat" element={<Chat />} />
        </Route>
        <Route path="/room/:bookingId" element={<VideoRoom />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
export default function App() {
  return (
    <BrowserRouter>
      <Pages />
    </BrowserRouter>
  );
}
