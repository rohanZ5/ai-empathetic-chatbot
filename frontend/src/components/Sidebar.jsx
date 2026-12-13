import React from 'react';
import { NavLink, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  MessageSquare,
  BookOpen,
  LayoutDashboard,
  Leaf,
  MapPin,
  UserRound,
  LogOut,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { NeedHelpButton } from './NeedHelp';
import './Sidebar.css';

const Sidebar = ({ onNeedHelp }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/signin');
  };

  const navItems = [
    { path: '/dashboard', label: 'Home', icon: LayoutDashboard },
    { path: '/chat', label: 'Chat', icon: MessageSquare },
    { path: '/journal', label: 'Journal', icon: BookOpen },
    { path: '/wellness', label: 'Wellness', icon: Leaf },
    { path: '/achievements', label: 'Achievements', icon: Trophy },
    { path: '/find-help', label: 'Find Help', icon: MapPin },
    { path: '/profile', label: 'Profile', icon: UserRound },
  ];

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.charAt(0).toUpperCase();
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2 className="logo">
          <span className="logo-mark" aria-hidden="true">
            <Leaf size={16} strokeWidth={1.75} />
          </span>
          SereneMind
        </h2>
        <p className="tagline">Your quiet space</p>
      </div>

      <nav className="sidebar-nav" aria-label="App">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} className="nav-icon" strokeWidth={1.75} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-help">
        <NeedHelpButton onClick={onNeedHelp} className="sidebar-help-btn" />
      </div>

      <div className="sidebar-footer">
        <Link to="/profile" className="user-profile" title="Open profile">
          {user?.avatar ? (
            <img src={user.avatar} alt="" className="avatar avatar-img" />
          ) : (
            <div className="avatar">{getInitials(user?.name)}</div>
          )}
          <div className="user-info">
            <span className="user-name">{user?.name || 'Guest'}</span>
            <div className="user-stats">
              <span className="streak" title="Current streak">
                <Leaf size={11} /> {user?.streakCount || 0}
              </span>
              <span className="points" title="Wellness points">
                <Sparkles size={11} /> {user?.points || 0}
              </span>
            </div>
            <span className="profile-edit-hint">Edit profile</span>
          </div>
        </Link>
        <button type="button" className="logout-btn" onClick={handleLogout}>
          <LogOut size={16} />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
