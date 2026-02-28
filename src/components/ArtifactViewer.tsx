"use client";

import {
  SandpackProvider,
  SandpackLayout,
  SandpackCodeEditor,
  SandpackPreview,
  useActiveCode,
} from "@codesandbox/sandpack-react";
import { useState } from "react";
import { Code2, MonitorPlay, Columns, Save } from "lucide-react";

function SyncButton({ onSync }: { onSync: (code: string) => void }) {
  const { code } = useActiveCode();
  return (
    <button
      onClick={() => onSync(code)}
      className="p-1 px-3 bg-blue-600/80 hover:bg-blue-500 text-white rounded text-xs transition-colors shadow-md flex items-center gap-1.5"
    >
      <Save size={14} />
      Sync Code
    </button>
  );
}

interface ArtifactViewerProps {
  code: string;
  onSync?: (code: string) => void;
}

type ViewMode = 'preview' | 'code' | 'split';

export function ArtifactViewer({ code, onSync }: ArtifactViewerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('split');

  return (
    <div className="flex-1 w-full h-full bg-[#1e1e1e] overflow-hidden relative flex flex-col">
      {/* View Toggle Bar */}
      <div className="h-10 bg-[#252526] border-b border-[#333] flex items-center justify-between px-3 shrink-0">
        <div className="flex items-center bg-[#1e1e1e] rounded-md p-0.5 border border-[#333]">
          <button
            onClick={() => setViewMode('code')}
            className={`px-3 py-1 flex items-center gap-1.5 text-xs rounded-sm transition-colors ${viewMode === 'code' ? 'bg-[#333] text-gray-200' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <Code2 size={14} /> Code
          </button>
          <button
            onClick={() => setViewMode('split')}
            className={`px-3 py-1 flex items-center gap-1.5 text-xs rounded-sm transition-colors ${viewMode === 'split' ? 'bg-[#333] text-gray-200' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <Columns size={14} /> Split
          </button>
          <button
            onClick={() => setViewMode('preview')}
            className={`px-3 py-1 flex items-center gap-1.5 text-xs rounded-sm transition-colors ${viewMode === 'preview' ? 'bg-[#333] text-gray-200' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <MonitorPlay size={14} /> Preview
          </button>
        </div>
      </div>

      <SandpackProvider
        template="react-ts"
        theme="dark"
        files={{
          "/App.tsx": code,
          "/public/index.html": `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body>
  <div id="root"></div>
</body>
</html>`,
        }}
        customSetup={{
          dependencies: {
            "lucide-react": "latest",
            "framer-motion": "latest",
          },
        }}
        options={{
          externalResources: ["https://cdn.tailwindcss.com"],
          classes: {
            "sp-layout": "h-full !border-none !rounded-none",
            "sp-wrapper": "h-full flex-col",
          },
        }}
      >
        <div className="flex-1 w-full relative h-full">
          <SandpackLayout className="h-full w-full bg-transparent flex">
            {(viewMode === 'code' || viewMode === 'split') && (
              <SandpackCodeEditor showTabs={true} className={`h-full !bg-[#1e1e1e] border-r border-[#333] ${viewMode === 'code' ? 'w-full flex-1' : 'w-1/2'}`} />
            )}
            {(viewMode === 'preview' || viewMode === 'split') && (
              <SandpackPreview showNavigator={false} className={`h-full bg-white ${viewMode === 'preview' ? 'w-full flex-1' : 'w-1/2'}`} />
            )}
          </SandpackLayout>

          {onSync && (
            <div className={`absolute bottom-4 right-4 z-10 ${viewMode === 'preview' ? 'hidden' : 'block'}`}>
              <SyncButton onSync={onSync} />
            </div>
          )}
        </div>
      </SandpackProvider>
    </div>
  );
}

