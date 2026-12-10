// The shell's screen switch. Add a screen by adding a `Screen` variant and a branch below;
// screens get navigation callbacks as props and never touch the switch themselves.
import { useState } from 'preact/hooks';
import { campaign, levels } from './levels.ts';
import { TitleScreen } from './screens/TitleScreen.tsx';
import { LevelScreen } from './screens/LevelScreen.tsx';
import { CampaignCompleteScreen } from './screens/CampaignCompleteScreen.tsx';

export type Screen = { kind: 'title' } | { kind: 'level'; id: number } | { kind: 'complete' };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' });
  const toTitle = () => setScreen({ kind: 'title' });
  const play = (id: number) => setScreen({ kind: 'level', id });

  switch (screen.kind) {
    case 'title':
      return <TitleScreen levels={campaign} onPlay={play} />;
    case 'level':
      return (
        <LevelScreen key={screen.id} level={levels.find(l => l.id === screen.id)!} levels={campaign}
          onPlay={play} onExit={toTitle} onComplete={() => setScreen({ kind: 'complete' })} />
      );
    case 'complete':
      return <CampaignCompleteScreen levels={campaign} onExit={toTitle} />;
  }
}
