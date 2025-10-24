import { execa } from 'execa';

export interface RipgrepMatch {
  filePath: string;
  lineNumber: number;
  line: string;
  matchText: string;
}

export async function ripgrepSearch(
  rootPath: string,
  pattern: string,
  options: {
    ignoreCase?: boolean;
    fileType?: string;
    maxCount?: number;
  } = {}
): Promise<RipgrepMatch[]> {
  const args = ['--json', pattern];

  if (options.ignoreCase) args.push('-i');
  if (options.fileType) args.push('-t', options.fileType);
  if (options.maxCount) args.push('-m', String(options.maxCount));

  try {
    const { stdout } = await execa('rg', args, {
      cwd: rootPath,
      reject: false,
    });

    const matches: RipgrepMatch[] = [];
    const lines = stdout.split('\n').filter(l => l.trim());

    for (const line of lines) {
      try {
        const json = JSON.parse(line);
        if (json.type === 'match') {
          matches.push({
            filePath: json.data.path.text,
            lineNumber: json.data.line_number,
            line: json.data.lines.text.trim(),
            matchText: json.data.submatches[0]?.match.text || '',
          });
        }
      } catch {
        // Skip invalid JSON lines
      }
    }

    return matches;
  } catch (error) {
    console.error('Ripgrep search failed:', error);
    return [];
  }
}