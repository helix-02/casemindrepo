import React, { useState, useRef, useEffect } from 'react';
import { NodeData, NodeType, NodeShape, InvestigationStatus, ConfidenceLevel, LayoutMode } from '../types';
import { MapPin, User, FileText, AlertTriangle, BookOpen, Paperclip, Activity, Settings, Database, PlayCircle, Split, CheckCircle2, XCircle, HelpCircle, Sparkles, MessageSquare } from 'lucide-react';

interface MindMapNodeProps {
  data: NodeData;
  x: number;
  y: number;
  isSelected: boolean;
  isHighlighted?: boolean;
  isDragging?: boolean;
  onSelect: (id: string) => void;
  onUpdateText: (id: string, newText: string) => void;
  onAddChild: (parentId: string) => void;
  onGenerateAI: (id: string) => void;
  isPresentationMode: boolean;
  layoutMode: string | LayoutMode;
}

const getNodeIcon = (type: NodeType) => {
  const props = { size: 15, className: "mr-2 shrink-0 transition-colors duration-300" };
  switch (type) {
    case NodeType.ROOT: return <BookOpen {...props} className={`${props.className} text-indigo-300 group-hover:text-indigo-200`} />;
    case NodeType.SUSPECT: return <User {...props} className={`${props.className} text-red-300 group-hover:text-red-200`} />;
    case NodeType.EVIDENCE: return <FileText {...props} className={`${props.className} text-cyan-300 group-hover:text-cyan-200`} />;
    case NodeType.LOCATION: return <MapPin {...props} className={`${props.className} text-emerald-300 group-hover:text-emerald-200`} />;
    case NodeType.LEAD: return <AlertTriangle {...props} className={`${props.className} text-amber-300 group-hover:text-amber-200`} />;
    case NodeType.PROCESS: return <Settings {...props} className={`${props.className} text-blue-300 group-hover:text-blue-200`} />;
    case NodeType.DECISION: return <Split {...props} className={`${props.className} text-fuchsia-300 group-hover:text-fuchsia-200`} />;
    case NodeType.DATABASE: return <Database {...props} className={`${props.className} text-slate-300 group-hover:text-slate-200`} />;
    case NodeType.START_END: return <PlayCircle {...props} className={`${props.className} text-violet-300 group-hover:text-violet-200`} />;
    default: return <Activity {...props} className={`${props.className} text-slate-400 group-hover:text-slate-300`} />;
  }
};

const getStatusIcon = (status: InvestigationStatus) => {
  switch (status) {
    case InvestigationStatus.VERIFIED:
      return <CheckCircle2 size={12} className="text-emerald-400" />;
    case InvestigationStatus.DISPROVEN:
      return <XCircle size={12} className="text-red-400" />;
    default:
      return <HelpCircle size={12} className="text-amber-400" />;
  }
};

const getShapeStyles = (shape: NodeShape, type: NodeType, isSelected: boolean, isHighlighted: boolean, confidence: ConfidenceLevel) => {
  const baseStyles = "backdrop-blur-xl transition-all duration-300 ease-out";
  
  // Border styles based on Confidence
  let borderStyle = "border";
  if (confidence === ConfidenceLevel.MEDIUM) borderStyle = "border border-dashed";
  if (confidence === ConfidenceLevel.LOW) borderStyle = "border border-dotted";
  if (confidence === ConfidenceLevel.HIGH) borderStyle = "border-2";

  // Specific Nebula Color Palettes
  const colorTheme = (() => {
    switch (type) {
      case NodeType.ROOT: return 'bg-indigo-950/60 border-indigo-500/50 text-indigo-50 hover:bg-indigo-900/80 hover:border-indigo-400 hover:shadow-[0_0_25px_rgba(99,102,241,0.3)]';
      case NodeType.SUSPECT: return 'bg-red-950/60 border-red-500/40 text-red-50 hover:bg-red-900/80 hover:border-red-400 hover:shadow-[0_0_20px_rgba(239,68,68,0.3)]';
      case NodeType.EVIDENCE: return 'bg-cyan-950/60 border-cyan-500/40 text-cyan-50 hover:bg-cyan-900/80 hover:border-cyan-400 hover:shadow-[0_0_20px_rgba(34,211,238,0.3)]';
      case NodeType.LOCATION: return 'bg-emerald-950/60 border-emerald-500/40 text-emerald-50 hover:bg-emerald-900/80 hover:border-emerald-400 hover:shadow-[0_0_20px_rgba(52,211,153,0.3)]';
      case NodeType.LEAD: return 'bg-amber-950/60 border-amber-500/40 text-amber-50 hover:bg-amber-900/80 hover:border-amber-400 hover:shadow-[0_0_20px_rgba(251,191,36,0.3)]';
      case NodeType.DECISION: return 'bg-fuchsia-950/60 border-fuchsia-500/40 text-fuchsia-50 hover:bg-fuchsia-900/80 hover:border-fuchsia-400 hover:shadow-[0_0_20px_rgba(232,121,249,0.3)]';
      case NodeType.PROCESS: return 'bg-blue-950/60 border-blue-500/40 text-blue-50 hover:bg-blue-900/80 hover:border-blue-400 hover:shadow-[0_0_20px_rgba(96,165,250,0.3)]';
      case NodeType.DATABASE: return 'bg-slate-800/80 border-slate-500/40 text-slate-100 hover:bg-slate-700/90 hover:border-slate-400 hover:shadow-[0_0_20px_rgba(148,163,184,0.2)]';
      case NodeType.START_END: return 'bg-violet-950/60 border-violet-500/40 text-violet-50 hover:bg-violet-900/80 hover:border-violet-400 hover:shadow-[0_0_20px_rgba(167,139,250,0.3)]';
      default: return 'bg-slate-900/60 border-slate-700/50 text-slate-300 hover:bg-slate-800/80 hover:border-slate-500 hover:shadow-[0_0_15px_rgba(148,163,184,0.1)]';
    }
  })();

  let interactionState = 'hover:scale-[1.03]';
  if (isSelected) {
     interactionState = 'ring-1 ring-white/60 shadow-[0_0_30px_rgba(255,255,255,0.15)] scale-[1.03] z-20';
  } else if (isHighlighted) {
     interactionState = 'ring-2 ring-cyan-400 shadow-[0_0_25px_rgba(34,211,238,0.5)] scale-[1.02] z-10';
  }

  let shapeClasses = "";
  switch (shape) {
    case NodeShape.RECTANGLE: shapeClasses = "rounded-sm"; break;
    case NodeShape.DIAMOND: shapeClasses = "rounded-sm rotate-45"; break;
    case NodeShape.CYLINDER: shapeClasses = "rounded-xl border-x-2 border-y"; break;
    case NodeShape.CIRCLE: shapeClasses = "rounded-full aspect-square flex items-center justify-center text-center px-4"; break;
    case NodeShape.ROUNDED: default: shapeClasses = "rounded-xl"; break;
  }

  return `${baseStyles} ${colorTheme} ${borderStyle} ${interactionState} ${shapeClasses}`;
};

const MindMapNode: React.FC<MindMapNodeProps> = ({
  data,
  x,
  y,
  isSelected,
  isHighlighted = false,
  isDragging,
  onSelect,
  onUpdateText,
  onAddChild,
  onGenerateAI,
  isPresentationMode,
  layoutMode
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(data.text);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (isPresentationMode) return;
    e.stopPropagation();
    setIsEditing(true);
  };

  const handleBlur = () => {
    setIsEditing(false);
    if (editText.trim() !== data.text) {
      onUpdateText(data.id, editText);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleBlur();
    }
  };

  const hasAttachments = data.attachments && data.attachments.length > 0;
  const commentCount = data.comments?.length || 0;
  const isDiamond = data.shape === NodeShape.DIAMOND;
  
  const wrapperStyle = {
    transform: `translate(${x}px, ${y}px) translate(-50%, -50%)`,
  };

  return (
    <div
      className={`absolute ${isDragging ? 'transition-none z-50' : 'transition-transform duration-300 ease-out z-10'} cursor-pointer group mindmap-node`}
      data-node-id={data.id}
      style={wrapperStyle}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(data.id);
      }}
      onDoubleClick={handleDoubleClick}
    >
      <div className="relative">
        {/* Status Badge */}
        {!isDiamond && !isPresentationMode && (
          <div className="absolute -top-2 -right-2 bg-slate-900 border border-slate-700 rounded-full p-0.5 z-30 shadow-md">
            {getStatusIcon(data.status)}
          </div>
        )}

        {/* Comment Badge (Top Right Offset) */}
        {commentCount > 0 && !isPresentationMode && (
           <div className="absolute -top-3 right-4 bg-orange-500 border border-orange-400 text-white rounded-full px-1.5 py-0.5 z-30 shadow-sm flex items-center justify-center min-w-[20px] h-[20px]">
             <span className="text-[10px] font-bold">{commentCount}</span>
           </div>
        )}

        <div
          className={`
            flex flex-col px-4 py-3
            ${getShapeStyles(data.shape, data.type, isSelected, isHighlighted, data.confidence)}
            ${isDiamond ? 'w-36 h-36 flex items-center justify-center' : 'min-w-[160px] max-w-[280px]'}
          `}
        >
          <div className={`flex items-center w-full ${isDiamond ? '-rotate-45 justify-center' : ''}`}>
            {!isDiamond && getNodeIcon(data.type)}
            
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                className="bg-transparent outline-none w-full text-sm font-semibold text-center text-white placeholder-white/50"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
              />
            ) : (
              <span className={`text-sm font-medium tracking-wide leading-tight truncate w-full block ${isDiamond ? 'text-center whitespace-normal line-clamp-3' : ''}`}>
                {data.text}
              </span>
            )}
          </div>

          {!isDiamond && (hasAttachments || data.notes || data.date || commentCount > 0) && (
            <div className="flex items-center gap-2 mt-2 opacity-60 group-hover:opacity-100 transition-opacity">
               {hasAttachments && <Paperclip size={12} className="text-blue-200" />}
               {commentCount > 0 && <MessageSquare size={12} className="text-orange-300" />}
               {data.notes && (
                 <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 truncate max-w-[80px]">
                   {data.notes}
                 </div>
               )}
               {data.date && (
                 <div className="text-[10px] text-slate-500 ml-auto">
                   {data.date}
                 </div>
               )}
            </div>
          )}
        </div>
      </div>

      {(isSelected && !isPresentationMode) && (
        <div className={`absolute -bottom-10 left-1/2 -translate-x-1/2 flex gap-2 z-50`}>
          <div className="flex bg-slate-900/90 backdrop-blur-md shadow-[0_0_15px_rgba(0,0,0,0.5)] rounded-full px-2 py-1 border border-slate-700 animate-in slide-in-from-top-2 duration-200">
            <button 
              onClick={(e) => { e.stopPropagation(); onAddChild(data.id); }}
              className="p-1.5 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white transition-colors flex items-center gap-1"
              title="Add Branch"
            >
              <span className="text-xs font-bold">Add Link</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
            </button>
            <div className="w-px h-4 bg-slate-700 mx-1"></div>
            <button 
              onClick={(e) => { e.stopPropagation(); onGenerateAI(data.id); }}
              className="p-1.5 hover:bg-slate-700 rounded-full text-purple-300 hover:text-purple-100 transition-colors flex items-center gap-1"
              title="AI Suggest"
            >
              <Sparkles size={14} />
              <span className="text-xs font-bold">Suggest</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default React.memo(MindMapNode);