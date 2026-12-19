import React from 'react';
import { JisrProvider, useJisr } from './context/JisrContext';
import { AppShell } from './components/AppShell';
import { WelcomeScreen } from './components/WelcomeScreen';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { HomeHub } from './components/HomeHub';
import { NeighborhoodHub } from './components/NeighborhoodHub';
import { MessagesView } from './components/MessagesView';
import { ChatModalView } from './components/ChatModalView';
import { RatingScreen } from './components/RatingScreen';
import { PlansAndRevenueView } from './components/PlansAndRevenueView';
import { PoliciesView } from './components/PoliciesView';
import { SupervisorPanel } from './components/SupervisorPanel';
import { RewardsHubView } from './components/RewardsHubView';

const JisrRouter: React.FC = () => {
  const { authReady, firebaseUser, user, activeMembership, screen } = useJisr();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl px-8 py-6 text-sm font-semibold text-[#0F213B]">
          Loading Jisr...
        </div>
      </div>
    );
  }

  // Public views always accessible inside the consistent civic AppShell
  if (screen === 'policies') {
    return (
      <AppShell>
        <PoliciesView />
      </AppShell>
    );
  }

  if (!firebaseUser || screen === 'welcome') {
    return (
      <AppShell>
        <WelcomeScreen />
      </AppShell>
    );
  }

  if (screen === 'onboarding' || !user || !user.acceptedTermsVersion || !activeMembership) {
    return (
      <AppShell>
        <OnboardingScreen />
      </AppShell>
    );
  }

  const isPending =
    activeMembership.approvalStatus === 'pending' && !user.isPlatformAdmin;

  if (screen === 'pending') {
    return (
      <AppShell>
        <PendingApprovalScreen />
      </AppShell>
    );
  }

  // Home button ALWAYS works: shows public overview when pending, or full HomeHub when approved
  if (screen === 'home' && isPending) {
    return (
      <AppShell>
        <WelcomeScreen />
      </AppShell>
    );
  }

  const renderInner = () => {
    if (isPending && screen !== 'plans') {
      return <PendingApprovalScreen />;
    }
    switch (screen) {
      case 'hub':
        return <NeighborhoodHub />;
      case 'messages':
        return <MessagesView />;
      case 'chat':
        return <ChatModalView />;
      case 'rating':
        return <RatingScreen />;
      case 'plans':
        return <PlansAndRevenueView />;
      case 'rewards':
        return <RewardsHubView />;
      case 'supervisor':
        return <SupervisorPanel />;
      case 'home':
      default:
        return <HomeHub />;
    }
  };

  return <AppShell>{renderInner()}</AppShell>;
};

export default function App() {
  return (
    <JisrProvider>
      <JisrRouter />
    </JisrProvider>
  );
}
