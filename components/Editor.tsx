import React, { useState, useCallback, useEffect, useRef } from 'react';
import { NodeData, NodeType, ChatMessage, Attachment, LayoutMode, Edge, NodeShape, InvestigationStatus, ConfidenceLevel, Comment } from '../types';
import MindMapCanvas from './MindMapCanvas';
import Sidebar from './Sidebar';
import { generateSubNodes, analyzeFileAndGenerateNodes, chatWithCase, hasApiKey } from '../services/geminiService';
import { BrainCircuit, Loader2, Download, Presentation, Layout, Save, FileImage, FileText, ArrowLeft, Check, Moon, Sun, Settings } from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { SettingsModal } from './SettingsModal';

interface EditorProps {
  projectId: string;
  onExit: () => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

// Helper to clean nodes before saving/exporting to remove potential circular refs from D3/DOM
// AND ensure no 'undefined' values are passed to Firestore
const sanitizeNode = (node: NodeData): any => {
  return {
    id: node.id,
    parentId: node.parentId ?? null, // Use nullish coalescing
    text: node.text || '',
    type: node.type || NodeType.NOTE,
    shape: node.shape || NodeShape.ROUNDED,
    notes: node.notes || '',
    attachments: node.attachments || [],
    comments: node.comments || [],
    status: node.status || InvestigationStatus.PENDING,
    confidence: node.confidence || ConfidenceLevel.MEDIUM,
    date: node.date ?? null,
    x: typeof node.x === 'number' ? node.x : 0,
    y: typeof node.y === 'number' ? node.y : 0,
    // Explicitly exclude any other properties
  };
};

const sanitizeEdge = (edge: Edge): any => {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label ?? null
  };
};

const Editor: React.FC<EditorProps> = ({ projectId, onExit, isDarkMode, onToggleTheme }) => {
  const [nodes, setNodes] = useState<NodeData[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(LayoutMode.MINDMAP);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [projectName, setProjectName] = useState("Loading...");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [isPresentationMode, setIsPresentationMode] = useState(false);
  const [savingStatus, setSavingStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Firestore Subscription
  useEffect(() => {
    if (!auth.currentUser) return;
    const projectRef = doc(db, `users/${auth.currentUser.uid}/projects/${projectId}`);
    
    const unsubscribe = onSnapshot(projectRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (isInitialLoad) {
           setNodes(data.nodes || []);
           setEdges(data.edges || []);
           setLayoutMode(data.layoutMode || LayoutMode.MINDMAP);
           setChatHistory(data.chatHistory || []);
           setProjectName(data.name || "Untitled");
           setIsInitialLoad(false);
        }
      }
    });
    return () => unsubscribe();
  }, [projectId, isInitialLoad]);

  // Auto-Save Logic (Quick Save)
  useEffect(() => {
    if (isInitialLoad || !auth.currentUser) return;

    setSavingStatus('saving');
    const timer = setTimeout(async () => {
      try {
        const projectRef = doc(db, `users/${auth.currentUser.uid}/projects/${projectId}`);
        // Sanitize nodes and edges to prevent "Converting circular structure to JSON" errors AND "Unsupported field value: undefined"
        const cleanNodes = nodes.map(sanitizeNode);
        const cleanEdges = edges.map(sanitizeEdge);
        
        await updateDoc(projectRef, {
          nodes: cleanNodes,
          edges: cleanEdges,
          layoutMode,
          chatHistory,
          updatedAt: Date.now(),
          nodeCount: nodes.length
        });
        setSavingStatus('saved');
      } catch (e) {
        console.error("Auto-save failed", e);
        setSavingStatus('error');
      }
    }, 1000); // 1 second debounce

    return () => clearTimeout(timer);
  }, [nodes, edges, layoutMode, chatHistory, projectId, isInitialLoad]);


  // -- Node Actions --

  const handleAddChild = useCallback((parentId: string) => {
    const newId = `node-${Date.now()}`;
    const parentNode = nodes.find(n => n.id === parentId);
    
    const newNode: NodeData = {
      id: newId,
      parentId,
      text: 'New Item',
      type: NodeType.LEAD,
      shape: NodeShape.ROUNDED,
      status: InvestigationStatus.PENDING,
      confidence: ConfidenceLevel.MEDIUM,
      x: (parentNode?.x || 0) + 100,
      y: (parentNode?.y || 0) + 50,
      comments: []
    };

    setNodes(prev => [...prev, newNode]);
    const newEdge: Edge = { id: `edge-${Date.now()}`, source: parentId, target: newId };
    setEdges(prev => [...prev, newEdge]);
    setSelectedId(newId);
  }, [nodes]);

  const handleUpdateText = useCallback((id: string, text: string) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, text } : n));
  }, []);

  const handleUpdateType = useCallback((id: string, type: NodeType) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, type } : n));
  }, []);

  const handleUpdateShape = useCallback((id: string, shape: NodeShape) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, shape } : n));
  }, []);

  const handleUpdateNotes = useCallback((id: string, notes: string) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, notes } : n));
  }, []);

  const handleUpdateMeta = useCallback((id: string, field: keyof NodeData, value: any) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, [field]: value } : n));
  }, []);

  const handleUpdateNodePosition = useCallback((id: string, x: number, y: number) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, x, y } : n));
  }, []);

  const handleDeleteNode = useCallback((id: string) => {
    if (id === 'root') return;
    const idsToDelete = new Set<string>();
    const findChildren = (targetId: string) => {
      idsToDelete.add(targetId);
      nodes.filter(n => n.parentId === targetId).forEach(child => findChildren(child.id));
      edges.filter(e => e.source === targetId).forEach(edge => {
         const targetNode = nodes.find(n => n.id === edge.target);
         if (targetNode) findChildren(targetNode.id);
      });
    };
    findChildren(id);
    
    setNodes(prev => prev.filter(n => !idsToDelete.has(n.id)));
    setEdges(prev => prev.filter(e => !idsToDelete.has(e.source) && !idsToDelete.has(e.target)));
    setSelectedId(null);
  }, [nodes, edges]);

  // -- Comment Actions --
  const handleAddComment = useCallback((nodeId: string, text: string) => {
    setNodes(prev => prev.map(n => {
      if (n.id === nodeId) {
        const newComment: Comment = {
          id: `cmt-${Date.now()}`,
          text,
          author: auth.currentUser?.email?.split('@')[0] || 'User',
          timestamp: Date.now(),
          likes: 0
        };
        return { ...n, comments: [...(n.comments || []), newComment] };
      }
      return n;
    }));
  }, []);

  const handleDeleteComment = useCallback((nodeId: string, commentId: string) => {
    setNodes(prev => prev.map(n => {
      if (n.id === nodeId) {
        return { ...n, comments: (n.comments || []).filter(c => c.id !== commentId) };
      }
      return n;
    }));
  }, []);

  const handleLikeComment = useCallback((nodeId: string, commentId: string) => {
    setNodes(prev => prev.map(n => {
      if (n.id === nodeId) {
         return {
           ...n,
           comments: (n.comments || []).map(c => 
             c.id === commentId ? { ...c, likes: c.likes + 1 } : c
           )
         };
      }
      return n;
    }));
  }, []);

  // -- File / Attachment Actions --
  const handleAddAttachment = useCallback((id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64String = reader.result as string;
      const base64Data = base64String.split(',')[1];
      const newAttachment: Attachment = {
        id: `att-${Date.now()}`,
        name: file.name,
        type: file.type.includes('image') ? 'image' : file.type.includes('pdf') ? 'pdf' : file.type.includes('audio') ? 'audio' : 'text',
        mimeType: file.type,
        data: base64Data
      };
      setNodes(prev => prev.map(n => {
        if (n.id === id) return { ...n, attachments: [...(n.attachments || []), newAttachment] };
        return n;
      }));
    };
    reader.readAsDataURL(file);
  }, []);

  const handleAnalyzeAttachment = useCallback(async (nodeId: string, attachment: Attachment) => {
    if (!hasApiKey()) {
      setIsSettingsOpen(true);
      alert("Please enter your Gemini API Key in settings to use AI features.");
      return;
    }
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;
    setIsAnalyzingFile(true);
    try {
      const findings = await analyzeFileAndGenerateNodes(node.text, { mimeType: attachment.mimeType, data: attachment.data });
      if (findings.length > 0) {
        const newNodes: NodeData[] = findings.map((f, idx) => ({
           id: `file-finding-${Date.now()}-${idx}`,
           parentId: nodeId,
           text: f.text,
           type: f.type || NodeType.EVIDENCE,
           shape: NodeShape.ROUNDED,
           status: InvestigationStatus.PENDING,
           confidence: ConfidenceLevel.MEDIUM,
           notes: f.notes,
           x: (node.x || 0) + 150, 
           y: (node.y || 0) + (idx * 50),
           comments: []
        }));
        const newEdges: Edge[] = newNodes.map(n => ({ id: `edge-${n.id}`, source: nodeId, target: n.id }));
        setNodes(prev => [...prev, ...newNodes]);
        setEdges(prev => [...prev, ...newEdges]);
      } else {
        alert("No clear leads extracted.");
      }
    } catch (e) { console.error(e); alert("Analysis failed."); } 
    finally { setIsAnalyzingFile(false); }
  }, [nodes]);

  // -- AI Features --
  const handleGenerateAI = useCallback(async (id: string) => {
    if (!hasApiKey()) {
      setIsSettingsOpen(true);
      alert("Please enter your Gemini API Key in settings to use AI features.");
      return;
    }
    const targetNode = nodes.find(n => n.id === id);
    if (!targetNode) return;
    setIsProcessingAI(true);
    try {
      const suggestions = await generateSubNodes(targetNode, nodes);
      const newNodes: NodeData[] = suggestions.map((s, index) => ({
        id: `ai-${Date.now()}-${index}`,
        parentId: id,
        text: s.text,
        type: s.type || NodeType.LEAD,
        shape: NodeShape.ROUNDED,
        status: InvestigationStatus.PENDING,
        confidence: ConfidenceLevel.LOW,
        notes: s.notes || 'Suggested by CaseMind AI',
        x: (targetNode.x || 0) + 200,
        y: (targetNode.y || 0) + (index * 60),
        comments: []
      }));
      const newEdges: Edge[] = newNodes.map(n => ({ id: `edge-${n.id}`, source: id, target: n.id }));
      if (newNodes.length > 0) {
        setNodes(prev => [...prev, ...newNodes]);
        setEdges(prev => [...prev, ...newEdges]);
      }
    } catch (e) { console.error(e); } 
    finally { setIsProcessingAI(false); }
  }, [nodes]);

  const handleSendChatMessage = useCallback(async (text: string) => {
    if (!hasApiKey()) {
      setIsSettingsOpen(true);
      // We don't return here immediately to allow the chat UI to show the "please configure" system message if the service handles it, 
      // but popping the modal is better UX.
    }
    const newMessage: ChatMessage = { id: `msg-${Date.now()}`, role: 'user', text, timestamp: Date.now() };
    setChatHistory(prev => [...prev, newMessage]);
    setIsChatLoading(true);
    try {
      const aiResponseText = await chatWithCase(chatHistory, nodes, text);
      const aiMessage: ChatMessage = { id: `msg-${Date.now() + 1}`, role: 'model', text: aiResponseText, timestamp: Date.now() };
      setChatHistory(prev => [...prev, aiMessage]);
    } catch (e) { console.error(e); } 
    finally { setIsChatLoading(false); }
  }, [chatHistory, nodes]);

  // -- Drag Mode Switching --
  const handleSwitchToManual = useCallback((updatedNodes: NodeData[]) => {
    // Commit the calculated positions to state so they don't jump
    setNodes(prev => prev.map(n => {
       const updated = updatedNodes.find(un => un.id === n.id);
       return updated ? { ...n, x: updated.x, y: updated.y } : n;
    }));
    setLayoutMode(LayoutMode.FREEFORM);
  }, []);

  // -- Export Logic --

  const getGraphBounds = useCallback(() => {
     // Robust bounds calculation using Computed Style Matrix
     // This avoids issues with browser-specific transform string formatting
     const nodeElements = Array.from(document.querySelectorAll('.mindmap-node')) as HTMLElement[];
     if (nodeElements.length === 0) return { minX: 0, minY: 0, width: 800, height: 600 };

     let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

     nodeElements.forEach((el) => {
        const transform = window.getComputedStyle(el).transform;
        
        let x = 0, y = 0;
        
        if (transform && transform !== 'none') {
           try {
             // DOMMatrix works in most modern browsers to parse matrix() or translate()
             const matrix = new DOMMatrixReadOnly(transform);
             x = matrix.m41;
             y = matrix.m42;
           } catch (e) {
             // Fallback: Try regex if DOMMatrix fails
             const match = transform.match(/matrix\([^,]+,\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*([^,]+),\s*([^)]+)\)/);
             if (match) {
               x = parseFloat(match[1]);
               y = parseFloat(match[2]);
             }
           }
        }
        
        // Assume generous bounds for the node content to avoid clipping
        const NODE_HALF_WIDTH = 180; 
        const NODE_HALF_HEIGHT = 100;

        minX = Math.min(minX, x - NODE_HALF_WIDTH);
        minY = Math.min(minY, y - NODE_HALF_HEIGHT);
        maxX = Math.max(maxX, x + NODE_HALF_WIDTH);
        maxY = Math.max(maxY, y + NODE_HALF_HEIGHT);
     });

     if (minX === Infinity || maxX === -Infinity) return { minX: 0, minY: 0, width: 800, height: 600 };

     const PADDING = 100; 

     return { 
       minX: minX - PADDING, 
       minY: minY - PADDING, 
       width: (maxX - minX) + (PADDING * 2), 
       height: (maxY - minY) + (PADDING * 2) 
     };
  }, []);

  const prepareCloneForExport = (originalContainer: HTMLElement, width: number, height: number, minX: number, minY: number) => {
    const clone = originalContainer.cloneNode(true) as HTMLElement;
    
    // 1. Clean container styles
    clone.classList.remove('overflow-hidden', 'w-full', 'h-full', 'fixed');
    clone.style.position = 'absolute';
    clone.style.top = '0';
    clone.style.left = '0';
    clone.style.width = `${width}px`;
    clone.style.height = `${height}px`;
    clone.style.overflow = 'visible';
    clone.style.zIndex = '-9999';
    clone.style.pointerEvents = 'none';
    clone.style.transform = 'none'; 
    clone.style.backgroundColor = isDarkMode ? '#020617' : '#f8fafc'; // Ensure background is opaque
    
    // 2. Inject override styles for print-safe rendering
    const style = document.createElement('style');
    style.innerHTML = `
      .backdrop-blur-xl { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
      .bg-indigo-950\\/60 { background-color: #1e1b4b !important; }
      .bg-red-950\\/60 { background-color: #450a0a !important; }
      .bg-cyan-950\\/60 { background-color: #083344 !important; }
      .bg-emerald-950\\/60 { background-color: #022c22 !important; }
      .bg-amber-950\\/60 { background-color: #451a03 !important; }
      .bg-fuchsia-950\\/60 { background-color: #4a044e !important; }
      .bg-blue-950\\/60 { background-color: #172554 !important; }
      .bg-slate-800\\/80 { background-color: #1e293b !important; }
      .bg-slate-900\\/60 { background-color: #0f172a !important; }
      .bg-violet-950\\/60 { background-color: #2e1065 !important; }
      .shadow-\\[0_0_30px_rgba\\(255\\,255\\,255\\,0\\.15\\)\\] { box-shadow: none !important; }
      * { text-shadow: none !important; }
    `;
    clone.appendChild(style);

    // 3. Reset transformation to bring content into view
    const wrapper = clone.querySelector('.origin-top-left') as HTMLElement;
    if (wrapper) { 
        // Move content so (minX, minY) aligns with (0,0) of the export canvas
        wrapper.style.transform = `translate(${-minX}px, ${-minY}px) scale(1)`; 
        wrapper.style.transformOrigin = '0 0';
        wrapper.style.width = '100%';
        wrapper.style.height = '100%';
    }

    // 4. Fix SVG dimensions
    const svg = clone.querySelector('svg');
    if (svg) {
        svg.setAttribute('width', `${width}`);
        svg.setAttribute('height', `${height}`);
        svg.style.width = `${width}px`;
        svg.style.height = `${height}px`;
        svg.style.position = 'absolute';
        svg.style.top = '0';
        svg.style.left = '0';
        svg.style.overflow = 'visible';
    }
    
    // 5. Remove UI controls
    const controls = clone.querySelector('.glass-panel'); 
    if (controls) controls.remove();

    return clone;
  };

  const handleExportPNG = async () => {
    const { minX, minY, width, height } = getGraphBounds();
    const originalContainer = document.getElementById('mindmap-canvas-container');
    if (!originalContainer) return;
    
    const clone = prepareCloneForExport(originalContainer, width, height, minX, minY);
    document.body.appendChild(clone);

    try {
      // Wait slightly longer for fonts/styles to settle
      await new Promise(resolve => setTimeout(resolve, 800));
      
      const canvas = await html2canvas(clone, { 
        backgroundColor: isDarkMode ? '#020617' : '#f8fafc', 
        width: width, 
        height: height,
        windowWidth: width,
        windowHeight: height,
        scale: 2, 
        useCORS: true, 
        logging: false,
        allowTaint: true,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
        ignoreElements: (element) => element.classList.contains('glass-panel')
      });
      
      const safeName = (projectName || "Untitled").replace(/[^a-z0-9]/gi, '_');
      const link = document.createElement('a'); 
      link.href = canvas.toDataURL('image/png', 1.0); 
      link.download = `casemind_${safeName}.png`; 
      link.click();
    } catch (e) { 
      console.error("PNG Export Failed:", e); 
      alert("Export failed. Please try again."); 
    } finally { 
      document.body.removeChild(clone); 
    }
  };

  const handleExportPDF = async () => {
    const { minX, minY, width, height } = getGraphBounds();
    const originalContainer = document.getElementById('mindmap-canvas-container');
    if (!originalContainer) return;

    const clone = prepareCloneForExport(originalContainer, width, height, minX, minY);
    document.body.appendChild(clone);

    try {
      await new Promise(resolve => setTimeout(resolve, 800));
      
      const canvas = await html2canvas(clone, { 
        backgroundColor: isDarkMode ? '#020617' : '#f8fafc', 
        width: width, 
        height: height,
        windowWidth: width,
        windowHeight: height,
        scale: 2, 
        useCORS: true,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0
      });

      const imgData = canvas.toDataURL('image/png');
      const orientation = width > height ? 'l' : 'p';
      
      const pdf = new jsPDF({ 
          orientation, 
          unit: 'pt', 
          format: [width, height] 
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, width, height);
      
      const safeName = (projectName || "Untitled").replace(/[^a-z0-9]/gi, '_');
      pdf.save(`casemind_report_${safeName}.pdf`);
    } catch (e) { 
      console.error("PDF Export Failed:", e); 
      alert("Export failed. Please try again."); 
    } finally { 
      document.body.removeChild(clone); 
    }
  };
  
  const handleExportJSON = () => {
    const safeName = (projectName || "Untitled").replace(/[^a-z0-9]/gi, '_');
    // Sanitize nodes before stringify to prevent circular reference errors
    const cleanNodes = nodes.map(sanitizeNode);
    const cleanEdges = edges.map(sanitizeEdge);
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({nodes: cleanNodes, edges: cleanEdges}, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `casemind_${safeName}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const updateProjectName = async (name: string) => {
    setProjectName(name);
    if (!auth.currentUser) return;
    try {
      await updateDoc(doc(db, `users/${auth.currentUser.uid}/projects/${projectId}`), { name });
    } catch (e) { console.error("Failed to rename project"); }
  };

  const selectedNode = nodes.find(n => n.id === selectedId) || null;

  return (
    <div className={`flex h-screen w-screen bg-slate-50 dark:bg-[#020617] text-slate-900 dark:text-slate-200 overflow-hidden font-sans relative transition-colors duration-300`}>
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      
      {/* Background Ambience */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-20 dark:opacity-40">
        <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-blue-500/20 dark:bg-blue-900/30 rounded-full blur-[100px] mix-blend-screen animate-pulse"></div>
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-purple-500/20 dark:bg-purple-900/20 rounded-full blur-[100px] mix-blend-screen"></div>
      </div>

      {/* Header */}
      {!isPresentationMode && (
        <div className="fixed top-0 left-0 right-0 h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 z-50 flex items-center justify-between px-6 shadow-sm">
          <div className="flex items-center gap-4">
            <button onClick={onExit} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 dark:text-slate-400">
               <ArrowLeft size={20} />
            </button>
            <div className="h-6 w-px bg-slate-300 dark:bg-slate-700"></div>
            <div>
              <input 
                value={projectName}
                onChange={(e) => updateProjectName(e.target.value)}
                className="font-bold text-slate-800 dark:text-slate-100 text-lg leading-tight tracking-tight bg-transparent border-none outline-none focus:ring-1 focus:ring-indigo-500 rounded px-1"
              />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold tracking-widest uppercase">Case File: {projectId.substring(0,8)}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
             <div className="text-[10px] font-medium text-slate-500 mr-2 flex items-center gap-1.5">
               {savingStatus === 'saved' && <><Check size={12} className="text-emerald-500"/> Saved</>}
               {savingStatus === 'saving' && <><Loader2 size={12} className="animate-spin text-indigo-500"/> Saving...</>}
               {savingStatus === 'error' && <span className="text-red-500">Save Error</span>}
             </div>
             
             {/* Tools */}
             <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700 mx-2">
                <button onClick={handleExportPNG} className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-md text-slate-500 dark:text-slate-400 transition-colors" title="Export PNG"><FileImage size={16} /></button>
                <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1"></div>
                <button onClick={handleExportPDF} className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-md text-slate-500 dark:text-slate-400 transition-colors" title="Export PDF"><FileText size={16} /></button>
                <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1"></div>
                <button onClick={handleExportJSON} className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-md text-slate-500 dark:text-slate-400 transition-colors" title="Save JSON"><Download size={16} /></button>
             </div>

             <button 
               onClick={() => setIsSettingsOpen(true)}
               className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
               title="API Settings"
             >
               <Settings size={18} />
             </button>

             <button onClick={onToggleTheme} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors">
               {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
             </button>

             <button 
               onClick={() => setIsPresentationMode(true)}
               className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-blue-900/20 border border-slate-200 dark:border-slate-700 hover:border-indigo-200 dark:hover:border-blue-500/50 rounded-lg transition-all"
             >
               <Presentation size={18} />
             </button>
          </div>
        </div>
      )}

      {/* Presentation Exit */}
      {isPresentationMode && (
        <div className="fixed top-4 right-4 z-50">
           <button onClick={() => setIsPresentationMode(false)} className="flex items-center gap-2 px-4 py-2 bg-slate-900/80 text-white backdrop-blur-md rounded-full text-sm font-medium hover:bg-slate-800 transition-all shadow-lg border border-slate-700">
             <Layout size={16} /> Exit Presentation
           </button>
        </div>
      )}

      {/* Main Content */}
      <div className={`flex-1 flex relative z-10 ${!isPresentationMode ? 'mt-16' : ''}`}>
        <div className="flex-1 relative">
           <MindMapCanvas 
             nodes={nodes}
             edges={edges}
             selectedId={selectedId}
             layoutMode={layoutMode}
             onSelectNode={setSelectedId}
             onUpdateNode={handleUpdateText}
             onUpdateNodePosition={handleUpdateNodePosition}
             onAddChild={handleAddChild}
             onGenerateAI={handleGenerateAI}
             isPresentationMode={isPresentationMode}
             onSwitchToManual={handleSwitchToManual}
           />
        </div>

        {!isPresentationMode && (
          <Sidebar 
            allNodes={nodes}
            selectedNode={selectedNode}
            onUpdateType={handleUpdateType}
            onUpdateShape={handleUpdateShape}
            onDeleteNode={handleDeleteNode}
            onUpdateNotes={handleUpdateNotes}
            onUpdateMeta={handleUpdateMeta}
            onAddAttachment={handleAddAttachment}
            onSelectNode={setSelectedId}
            chatHistory={chatHistory}
            onSendChatMessage={handleSendChatMessage}
            isChatLoading={isChatLoading}
            isAnalyzingFile={isAnalyzingFile}
            layoutMode={layoutMode}
            onToggleLayoutMode={() => setLayoutMode(prev => prev === LayoutMode.MINDMAP ? LayoutMode.FREEFORM : LayoutMode.MINDMAP)}
            onAnalyzeAttachment={handleAnalyzeAttachment}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
            onLikeComment={handleLikeComment}
          />
        )}
      </div>
    </div>
  );
};

export default Editor;