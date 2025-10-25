// Type declarations for react-syntax-highlighter deep imports
declare module 'react-syntax-highlighter/dist/esm/light' {
  export { Light as default } from 'react-syntax-highlighter';
  export * from 'react-syntax-highlighter';
}

declare module 'react-syntax-highlighter/dist/esm/styles/hljs' {
  const styles: { [key: string]: any };
  export default styles;
  export const vs2015: any;
  export const vscDarkPlus: any;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/*' {
  const language: any;
  export default language;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/typescript' {
  const typescript: any;
  export default typescript;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/javascript' {
  const javascript: any;
  export default javascript;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/python' {
  const python: any;
  export default python;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/bash' {
  const bash: any;
  export default bash;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/json' {
  const json: any;
  export default json;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/css' {
  const css: any;
  export default css;
}

declare module 'react-syntax-highlighter/dist/esm/languages/hljs/xml' {
  const xml: any;
  export default xml;
}

