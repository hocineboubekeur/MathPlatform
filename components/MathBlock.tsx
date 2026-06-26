'use client';

import 'katex/dist/katex.min.css';
import TeX from '@matejmazur/react-katex';

type MathBlockProps = {
  latex: string;
  inline?: boolean;
};

export function MathBlock({ latex, inline = false }: MathBlockProps) {
  // FIXED: Dynamically toggle the parent wrapper tag between span and div 
  // to enforce strict HTML validation semantics inside paragraph tags
  const WrapperTag = inline ? 'span' : 'div';
  
  return (
    <WrapperTag className={inline ? 'inline-block text-current' : 'my-4 overflow-x-auto w-full text-gray-900 dark:text-white'}>
      <TeX
        math={latex}
        block={!inline}
        // FIXED: Ensure error notifications are also fully inline-compliant if inside a paragraph
        renderError={(error) => (
          inline ? (
            <span 
              className="px-1 py-0.5 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-[11px] rounded border border-red-200 dark:border-red-900/50 font-mono mx-0.5 shadow-3xs"
              title={error.message}
            >
              ⚠️ Math Error
            </span>
          ) : (
            <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-sm rounded border border-red-200 dark:border-red-900/50 my-2">
              <p className="font-semibold text-xs">Failed to render LaTeX formula:</p>
              <pre className="mt-1 whitespace-pre-wrap break-words text-xs bg-white dark:bg-gray-900 p-2 rounded border border-red-100 dark:border-gray-800 font-mono text-gray-900 dark:text-gray-100">
                {latex}
              </pre>
              <p className="text-xs text-red-500 dark:text-red-400 mt-1.5">Reason: {error.message}</p>
            </div>
          )
        )}
      />
    </WrapperTag>
  );
}