// The shell's screen switch. Add a screen by adding a `Screen` variant and a branch below;
// screens get navigation callbacks as props and never touch the switch themselves.
import { useState } from 'preact/hooks';
import { levels } from './levels.ts';
import { TitleScreen } from './screens/TitleScreen.tsx';
import { LevelScreen } from './screens/LevelScreen.tsx';

export type Screen = { kind: 'title' } | { kind: 'level'; id: number };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' });
  const toTitle = () => setScreen({ kind: 'title' });

  switch (screen.kind) {
    case 'title':
      return <TitleScreen levels={levels} onPlay={id => setScreen({ kind: 'level', id })} />;
    case 'level':
      return <LevelScreen level={levels.find(l => l.id === screen.id)!} onExit={toTitle} />;
  }
}
