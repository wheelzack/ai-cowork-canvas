export interface Artifact {
  type: string;
  content: string;
}

export function parseArtifact(text: string): Artifact | null {
  // Matches up to a closing tag OR the end of the text (for streaming partial responses)
  const match = text.match(/<artifact\s+type=['"](react)['"]>([\s\S]*?)(?:<\/artifact>|$)/i);
  if (match) {
    return {
      type: match[1],
      content: match[2].trim(),
    };
  }
  return null;
}
