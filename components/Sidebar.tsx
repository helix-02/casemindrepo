import React, { useState, useRef, useMemo, useEffect } from 'react';
import { NodeData, NodeType, NodeShape, Attachment, LayoutMode, InvestigationStatus, ConfidenceLevel, ChatMessage } from '../types';
import { Trash2, Paperclip, Info, Upload, FileText, Image as ImageIcon, Mic, Layout, Grid, Square, Circle, Box, Triangle, ListFilter, Calendar, Search, MessageSquare, Send, Loader2, Sparkles, BrainCircuit, ThumbsUp, User } from 'lucide-react';

interface SidebarProps {
  allNodes: NodeData[];
  selectedNode: NodeData | null;
  onUpdateType: (id: string, type: NodeType) => void;
  onUpdateShape: (id: string, shape: NodeShape) => void;
  onDeleteNode: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onUpdateMeta: (id: string, field: keyof NodeData, value: any) => void;
  onAddAttachment: (id: string, file: File) => void;
  onSelectNode: (id: string) => void;
  layoutMode: LayoutMode;
  onToggleLayoutMode: () => void;
  chatHistory: ChatMessage[];
  onSendChatMessage: (text: string) => void;
  isChatLoading: boolean;
  isAnalyzingFile: boolean;
  onAnalyzeAttachment: (nodeId: string, attachment: Attachment) => void;
  onAddComment: (nodeId: string, text: string) => void;
  onDeleteComment: (nodeId: string, commentId: string) => void;
  onLikeComment: (nodeId: string, commentId: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ 
  allNodes, selectedNode, onUpdateType, onUpdateShape, onDeleteNode, onUpdateNotes, onUpdateMeta,
  onAddAttachment, onSelectNode, layoutMode, onToggleLayoutMode, chatHistory, onSendChatMessage,
  isChatLoading, isAnalyzingFile, onAnalyzeAttachment, onAddComment, onDeleteComment, onLikeComment
}) => {
  const [activeTab, setActiveTab] = useState<'details' | 'log' | 'chat' | 'comments'>('details');
  const [searchTerm, setSearchTerm] = useState('');
  const [newComment, setNewComment] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && selectedNode) {
      onAddAttachment(selectedNode.id, e.target.files[0]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  useEffect(() => {
    if (selectedNode && activeTab !== 'comments') setActiveTab('details');
  }, [selectedNode]);

  const sortedNodes = useMemo(() => {
    return [...allNodes]
      .filter(n => n.text.toLowerCase().includes(searchTerm.toLowerCase()) || n.notes?.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => {
        if (a.date && b.date) return a.date.localeCompare(b.date);
        if (a.date) return -1; if (b.date) return 1; return 0;
      });
  }, [allNodes, searchTerm]);

  // -- Components --
  
  const renderChat = () => (
    <div className="flex flex-col h-full bg-slate-50/50 dark:bg-slate-900/50">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatHistory.length === 0 && (
                <div className="text-center text-slate-500 mt-10">
                    <MessageSquare size={32} className="mx-auto mb-2 opacity-20" />
                    <p className="text-sm">Start an investigation chat...</p>
                </div>
            )}
            {chatHistory.map(msg => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-lg p-3 text-sm ${msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 shadow-sm'}`}>
                         <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                </div>
            ))}
            {isChatLoading && (
                <div className="flex justify-start">
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2 shadow-sm">
                        <Loader2 className="animate-spin" size={14} /> CaseMind is thinking...
                    </div>
                </div>
            )}
        </div>
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
            <form onSubmit={(e) => {
                e.preventDefault();
                const input = (e.target as any).elements.message;
                if(input.value.trim()) {
                    onSendChatMessage(input.value);
                    input.value = '';
                }
            }} className="relative">
                <input name="message" className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-4 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors" placeholder="Ask CaseMind..." autoComplete="off" />
                <button type="submit" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-indigo-500 hover:text-indigo-600 dark:hover:text-white transition-colors">
                    <Send size={16} />
                </button>
            </form>
        </div>
    </div>
  );

  const renderComments = () => {
    if (!selectedNode) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-slate-400 p-6 text-center">
           <MessageSquare size={32} className="mx-auto mb-3 opacity-20" />
           <p className="text-sm">Select a node to view comments.</p>
        </div>
      );
    }
    const comments = selectedNode.comments || [];
    return (
      <div className="flex flex-col h-full bg-slate-50/50 dark:bg-slate-900/50">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
           <div className="flex items-center gap-2 mb-1">
             <div className="w-1 h-4 bg-orange-500 rounded-full"></div>
             <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Discussion</h3>
           </div>
           <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{selectedNode.text}</p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
           {comments.length === 0 && (
             <div className="text-center text-slate-400 mt-8">
               <p className="text-xs">No comments yet. Be the first.</p>
             </div>
           )}
           {comments.map(comment => (
             <div key={comment.id} className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3 group shadow-sm">
               <div className="flex justify-between items-start mb-2">
                 <div className="flex items-center gap-2">
                   <div className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-[10px] text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                     {comment.author.substring(0, 2).toUpperCase()}
                   </div>
                   <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{comment.author}</span>
                   <span className="text-[10px] text-slate-400">{new Date(comment.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                 </div>
                 <button onClick={() => onDeleteComment(selectedNode.id, comment.id)} className="text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                   <Trash2 size={12} />
                 </button>
               </div>
               <p className="text-sm text-slate-600 dark:text-slate-300 mb-3 leading-relaxed">{comment.text}</p>
               <div className="flex items-center gap-4">
                 <button onClick={() => onLikeComment(selectedNode.id, comment.id)} className={`flex items-center gap-1.5 text-xs transition-colors ${comment.likes > 0 ? 'text-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                   <ThumbsUp size={12} className={comment.likes > 0 ? "fill-current" : ""} />
                   <span>{comment.likes > 0 ? comment.likes : 'Like'}</span>
                 </button>
               </div>
             </div>
           ))}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
           <div className="relative">
             <textarea 
               value={newComment}
               onChange={(e) => setNewComment(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if(newComment.trim()) { onAddComment(selectedNode.id, newComment); setNewComment(''); } } }}
               className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-10 py-3 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors resize-none h-20"
               placeholder="Add a comment... (Shift+Enter for new line)" 
             />
             <button onClick={() => { if(newComment.trim()) { onAddComment(selectedNode.id, newComment); setNewComment(''); } }} className="absolute right-2 bottom-2 p-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors shadow-lg">
               <Send size={14} />
             </button>
           </div>
        </div>
      </div>
    );
  };

  const renderLog = () => (
    <div className="flex flex-col h-full bg-slate-50/50 dark:bg-slate-900/50">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
          <input 
            type="text" 
            placeholder="Search evidence..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {sortedNodes.map(node => (
          <div 
            key={node.id}
            onClick={() => onSelectNode(node.id)}
            className={`p-3 rounded-lg border cursor-pointer transition-colors ${node.id === selectedNode?.id ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-500/50' : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'}`}
          >
            <div className="flex justify-between items-start mb-1">
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${node.status === InvestigationStatus.VERIFIED ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'}`}>
                {node.type}
              </span>
              {node.date && <span className="text-[10px] text-slate-400 flex items-center gap-1"><Calendar size={10}/> {node.date}</span>}
            </div>
            <div className="font-medium text-sm text-slate-800 dark:text-slate-200 truncate">{node.text}</div>
            {node.notes && <div className="text-xs text-slate-500 truncate mt-1">{node.notes}</div>}
          </div>
        ))}
        {sortedNodes.length === 0 && (
          <div className="text-center text-slate-400 py-8 text-xs">No matching evidence found.</div>
        )}
      </div>
    </div>
  );

  const renderDetails = () => {
    if (!selectedNode) {
       return (
        <div className="flex flex-col items-center justify-center h-full text-slate-400 p-6 space-y-6">
          <div className="text-center">
            <Info className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p className="text-sm font-medium">Select a node to inspect.</p>
          </div>
          <div className="w-full pt-6 border-t border-slate-200 dark:border-slate-800">
             <h3 className="text-xs font-bold text-slate-400 uppercase mb-4 text-center">Investigation View</h3>
             <button onClick={onToggleLayoutMode} className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all ${layoutMode === LayoutMode.FREEFORM ? 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-500/50 text-indigo-600 dark:text-indigo-300' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'}`}>
               <span className="text-sm font-semibold flex items-center gap-2">
                 {layoutMode === LayoutMode.MINDMAP ? <Layout size={16} /> : <Grid size={16} />}
                 {layoutMode === LayoutMode.MINDMAP ? 'Mind Map (Auto)' : 'Board (Manual)'}
               </span>
               <div className={`w-10 h-5 rounded-full relative transition-colors ${layoutMode === LayoutMode.FREEFORM ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-700'}`}>
                 <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${layoutMode === LayoutMode.FREEFORM ? 'left-6' : 'left-1'}`} />
               </div>
             </button>
          </div>
        </div>
       );
    }

    return (
      <div className="flex flex-col h-full overflow-y-auto">
         <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 sticky top-0 z-10 backdrop-blur-md">
           <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">{selectedNode.type}</div>
           <div className="text-xl font-bold text-slate-800 dark:text-slate-100 leading-tight break-words">{selectedNode.text}</div>
         </div>

         <div className="p-5 space-y-6">
           <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Confidence</label>
                <select value={selectedNode.confidence} onChange={(e) => onUpdateMeta(selectedNode.id, 'confidence', e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded p-2 focus:ring-1 focus:ring-indigo-500 outline-none">
                  <option value={ConfidenceLevel.HIGH}>High (Proven)</option>
                  <option value={ConfidenceLevel.MEDIUM}>Medium (Likely)</option>
                  <option value={ConfidenceLevel.LOW}>Low (Rumor)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Status</label>
                <select value={selectedNode.status} onChange={(e) => onUpdateMeta(selectedNode.id, 'status', e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded p-2 focus:ring-1 focus:ring-indigo-500 outline-none">
                  <option value={InvestigationStatus.VERIFIED}>Verified</option>
                  <option value={InvestigationStatus.PENDING}>Pending</option>
                  <option value={InvestigationStatus.DISPROVEN}>Disproven</option>
                </select>
              </div>
           </div>
           <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Timeline Date</label>
              <input type="date" value={selectedNode.date || ''} onChange={(e) => onUpdateMeta(selectedNode.id, 'date', e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm rounded p-2 focus:ring-1 focus:ring-indigo-500 outline-none appearance-none" />
           </div>
           <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-3">Classification</label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(NodeType) as Array<keyof typeof NodeType>).map((typeKey) => (
                  <button key={typeKey} onClick={() => onUpdateType(selectedNode.id, NodeType[typeKey])} className={`text-[10px] py-2 px-2 rounded border font-medium truncate transition-all text-center ${selectedNode.type === NodeType[typeKey] ? 'bg-indigo-50 dark:bg-blue-900/30 border-indigo-500 text-indigo-600 dark:text-blue-300' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
                    {NodeType[typeKey]}
                  </button>
                ))}
              </div>
           </div>
           <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-3">Shape</label>
              <div className="flex gap-2">
                {[
                  { shape: NodeShape.ROUNDED, icon: <Square className="rounded-md" size={16} />, label: "Card" },
                  { shape: NodeShape.RECTANGLE, icon: <Square size={16} />, label: "Rect" },
                  { shape: NodeShape.DIAMOND, icon: <Triangle className="rotate-45" size={16} />, label: "Decision" },
                  { shape: NodeShape.CYLINDER, icon: <Box size={16} />, label: "DB" },
                  { shape: NodeShape.CIRCLE, icon: <Circle size={16} />, label: "Start" },
                ].map((item) => (
                  <button key={item.shape} onClick={() => onUpdateShape(selectedNode.id, item.shape)} title={item.label} className={`w-9 h-9 flex items-center justify-center rounded border transition-all ${selectedNode.shape === item.shape ? 'bg-indigo-600 border-indigo-600 text-white shadow-md' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-700 dark:hover:text-slate-200'}`}>
                    {item.icon}
                  </button>
                ))}
              </div>
           </div>
           <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-3">Investigator Notes</label>
              <textarea value={selectedNode.notes || ''} onChange={(e) => onUpdateNotes(selectedNode.id, e.target.value)} className="w-full h-32 p-3 text-sm text-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none resize-none bg-white dark:bg-slate-800/50" placeholder="Details, dates, or observations..." />
           </div>
           <div>
             <div className="flex items-center justify-between mb-3">
               <label className="text-xs font-bold text-slate-400 uppercase">Evidence Files</label>
               <button onClick={() => fileInputRef.current?.click()} className="text-indigo-500 hover:text-indigo-400 text-xs font-semibold flex items-center gap-1">
                 <Upload size={12} /> Upload
               </button>
               <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileUpload} accept="image/*,application/pdf,audio/*,text/plain" />
             </div>
             <div className="space-y-2">
               {selectedNode.attachments?.map((att) => (
                 <div key={att.id} className="group relative bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
                   <div className="flex items-start gap-3">
                     <div className="w-8 h-8 rounded bg-slate-100 dark:bg-slate-700 flex items-center justify-center shrink-0 text-slate-400">
                        {att.type === 'image' && <ImageIcon size={16} />}
                        {att.type === 'pdf' && <FileText size={16} />}
                        {att.type === 'audio' && <Mic size={16} />}
                        {att.type === 'text' && <FileText size={16} />}
                     </div>
                     <div className="flex-1 min-w-0">
                       <p className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{att.name}</p>
                       <p className="text-xs text-slate-500">{att.mimeType}</p>
                     </div>
                     <button onClick={() => onAnalyzeAttachment(selectedNode.id, att)} disabled={isAnalyzingFile} className="opacity-0 group-hover:opacity-100 p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-indigo-600 text-slate-500 hover:text-white rounded transition-all" title="Analyze with AI">
                       {isAnalyzingFile ? <Loader2 size={14} className="animate-spin"/> : <BrainCircuit size={14}/>}
                     </button>
                   </div>
                 </div>
               ))}
               {(!selectedNode.attachments || selectedNode.attachments.length === 0) && (
                 <div className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-4 text-center">
                   <p className="text-xs text-slate-400">No evidence attached yet.</p>
                 </div>
               )}
             </div>
           </div>
           <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <button onClick={() => onDeleteNode(selectedNode.id)} disabled={selectedNode.type === NodeType.ROOT} className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${selectedNode.type === NodeType.ROOT ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed' : 'bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 hover:border-red-300 dark:hover:border-red-800'}`}>
                <Trash2 className="w-4 h-4" /> Remove Node
              </button>
           </div>
         </div>
      </div>
    );
  };

  return (
    <div className="w-96 border-l border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl flex flex-col h-full shadow-2xl z-20">
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button onClick={() => setActiveTab('details')} className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'details' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>Details</button>
        <button onClick={() => setActiveTab('comments')} className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'comments' ? 'border-orange-500 text-orange-500 dark:text-orange-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>Discuss</button>
        <button onClick={() => setActiveTab('log')} className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'log' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>Evidence</button>
        <button onClick={() => setActiveTab('chat')} className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'chat' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>AI</button>
      </div>
      <div className="flex-1 overflow-hidden relative">
        {activeTab === 'details' && renderDetails()}
        {activeTab === 'comments' && renderComments()}
        {activeTab === 'log' && renderLog()}
        {activeTab === 'chat' && renderChat()}
      </div>
    </div>
  );
};
export default Sidebar;
