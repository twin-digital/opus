import type { ComponentProps, ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkBreaks from 'remark-breaks'
import { Quote } from '@thrashplay/wishem-ui'

export type MarkdownTone = 'spirit' | 'plain'

export interface MarkdownProps {
  /**
   * The Markdown text. Raw HTML in it shows as text.
   */
  children: string
  /**
   * The color of the text. Default: `spirit`.
   */
  tone?: MarkdownTone
}

const toneClass: Record<MarkdownTone, string> = {
  spirit: 'text-spirit-text',
  plain: 'text-fg',
}

const WEB_LINK = /^https?:\/\//i

const Heading = ({ children }: { children?: ReactNode }) => <p className='font-semibold'>{children}</p>

const Link = ({ href, children }: ComponentProps<'a'>) =>
  href !== undefined && WEB_LINK.test(href) ?
    <a href={href} target='_blank' rel='noopener noreferrer' className='text-accent-text underline'>
      {children}
    </a>
  : <span>{children}</span>

const components: Components = {
  p: ({ children }) => <p>{children}</p>,
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
  strong: ({ children }) => <strong className='font-semibold'>{children}</strong>,
  em: ({ children }) => <em className='italic'>{children}</em>,
  code: ({ children }) => (
    <code className='rounded-sm bg-fg/10 px-1 font-mono text-[0.92em] font-medium text-fg'>{children}</code>
  ),
  pre: ({ children }) => (
    <pre
      tabIndex={0}
      role='group'
      aria-label='Code'
      className='max-w-full overflow-auto rounded-md border border-line bg-ground p-3 font-mono text-small whitespace-pre text-fg [&>code]:bg-transparent [&>code]:p-0 [&>code]:font-normal'
    >
      {children}
    </pre>
  ),
  ul: ({ children }) => <ul className='list-disc ps-5'>{children}</ul>,
  ol: ({ children }) => <ol className='list-decimal ps-5'>{children}</ol>,
  li: ({ children }) => <li className='not-first:mt-1'>{children}</li>,
  blockquote: ({ children }) => <Quote>{children}</Quote>,
  hr: () => <hr className='m-0 h-px w-full border-0 bg-line' />,
  a: Link,
  img: ({ alt }) => (alt === undefined || alt === '' ? null : <span>{alt}</span>),
}

const onlyWebLinks = (url: string) => (WEB_LINK.test(url) ? url : '')

/**
 * Shows a Markdown text of the agent as formatted text. The text is not trusted: raw HTML shows as text, headings
 * show at the body scale, a link with a scheme other than `http` or `https` shows as its text, an `http` or
 * `https` link opens in a new tab, and an image shows as its alt text and loads nothing. Tables show as text. A single
 * line break in a paragraph shows as a line break.
 */
export const Markdown = ({ children, tone = 'spirit' }: MarkdownProps) => (
  <div className={`grid min-w-0 gap-2 text-ui break-words ${toneClass[tone]}`}>
    <ReactMarkdown components={components} remarkPlugins={[remarkBreaks]} urlTransform={onlyWebLinks}>
      {children}
    </ReactMarkdown>
  </div>
)
