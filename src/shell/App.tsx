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
  const play = (id: number) => setScreen({ kind: 'level', id });

  switch (screen.kind) {
    case 'title':
      return <TitleScreen levels={levels} onPlay={play} />;
    case 'level':
      return (
        <LevelScreen key={screen.id} level={levels.find(l => l.id === screen.id)!} levels={levels}
          onPlay={play} onExit={toTitle} />
      );
  }
}
