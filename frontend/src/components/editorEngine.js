import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';
import TypescriptWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker.js?worker';
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker.js?worker';
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker.js?worker';

// Resolve the editor and its workers from this deployment, including on restricted networks.
self.MonacoEnvironment = {
  getWorker(_, language) {
    if (language === 'javascript' || language === 'typescript') return new TypescriptWorker();
    if (language === 'css') return new CssWorker();
    if (language === 'html') return new HtmlWorker();
    return new EditorWorker();
  },
};
monaco.editor.defineTheme('skillswap', {
  base: 'vs-dark',
  inherit: true,
  rules: [{ token: 'comment', foreground: '93B99E' }],
  colors: {
    'editor.background': '#18191C',
    'editorLineNumber.foreground': '#A7A9B1',
    'editorCursor.foreground': '#5ED3B3',
  },
});
loader.config({ monaco });
