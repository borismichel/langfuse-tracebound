// App entry: mounts the shell into #app. Everything the game needs is bundled into the one HTML file.
import { render } from 'preact';
import './shell/global.css';
import { App } from './shell/App.tsx';

render(<App />, document.getElementById('app')!);
