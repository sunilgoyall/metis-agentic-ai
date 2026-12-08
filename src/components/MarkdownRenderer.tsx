import { Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownRendererProps {
  content: string;
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const rawCode = String(children ?? "").replace(/\n$/, "");
  const match = /language-([\w-]+)/.exec(className || "");
  const language = match?.[1] || "code";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  return (
    <div className="my-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-100/80 dark:bg-[#0E1116] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-neutral-200 dark:border-white/10 text-xs text-neutral-500 dark:text-neutral-400">
        <span className="font-mono">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono text-neutral-800 dark:text-neutral-200">
        <code>{rawCode}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <div className="space-y-3.5 text-[15px] leading-[1.7] text-neutral-800 dark:text-neutral-200 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-editorial text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white mt-5 mb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-editorial text-xl font-semibold tracking-tight text-neutral-900 dark:text-white mt-5 mb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-neutral-900 dark:text-white mt-4 mb-1.5">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-[1.72]">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-100/70 dark:bg-white/[0.03] px-4 py-3 text-neutral-700 dark:text-neutral-300 italic">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-700 dark:text-[#E5A93B] underline underline-offset-4 hover:opacity-80"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-lg border border-neutral-200 dark:border-white/10">
              <table className="w-full text-sm text-left border-collapse tabular-nums">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-neutral-100 dark:bg-white/[0.04] text-neutral-700 dark:text-neutral-300 border-b border-neutral-200 dark:border-white/10">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 border-t border-neutral-200/70 dark:border-white/5">
              {children}
            </td>
          ),
          code: ({ className, children, ...rest }) => {
            const isBlock = Boolean(className) || String(children).includes("\n");
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code
                {...rest}
                className="px-1.5 py-0.5 rounded bg-neutral-200/70 dark:bg-white/10 font-mono text-[13px] text-neutral-900 dark:text-neutral-100"
              >
                {children}
              </code>
            );
          },
          hr: () => (
            <hr className="my-5 border-neutral-200 dark:border-white/10" />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
