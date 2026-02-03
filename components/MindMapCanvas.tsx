import React, { useMemo, useState, useRef, useEffect } from 'react';
import * as d3 from 'd3';
import { NodeData, Edge, Point, LayoutMode } from '../types';
import MindMapNode from './MindMapNode';

interface MindMapCanvasProps {
  nodes: NodeData[];
  edges: Edge[];
  selectedId: string | null;
  layoutMode: LayoutMode;
  onSelectNode: (id: string | null) => void;
  onUpdateNode: (id: string, text: string) => void;
  onUpdateNodePosition: (id: string, x: number, y: number) => void;
  onAddChild: (parentId: string) => void;
  onGenerateAI: (id: string) => void;
  isPresentationMode: boolean;
  onSwitchToManual: (nodes: NodeData[]) => void;
}

const MindMapCanvas: React.FC<MindMapCanvasProps> = ({
  nodes,
  edges,
  selectedId,
  layoutMode,
  onSelectNode,
  onUpdateNode,
  onUpdateNodePosition,
  onAddChild,
  onGenerateAI,
  isPresentationMode,
  onSwitchToManual
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const [dragStart, setDragStart] = useState<Point | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [activeEdgeId, setActiveEdgeId] = useState<string | null>(null);

  // Initialize Zoom/Pan Center
  useEffect(() => {
    if (containerRef.current && nodes.length > 0 && transform.x === 0 && transform.y === 0) {
      const { width, height } = containerRef.current.getBoundingClientRect();
      setTransform(prev => ({ ...prev, x: width / 2 - 100, y: height / 2 }));
    }
  }, [nodes.length]);

  // Deselect edge when a node is selected
  useEffect(() => {
    if (selectedId) setActiveEdgeId(null);
  }, [selectedId]);

  // -- Layout Calculation --
  
  // 1. Mind Map (Tree) Mode
  const treeLayout = useMemo(() => {
    if (layoutMode !== LayoutMode.MINDMAP || nodes.length === 0) return { nodes: [], links: [] };

    try {
      const stratify = d3.stratify<NodeData>()
        .id(d => d.id)
        .parentId(d => d.parentId);

      const rootNode = stratify(nodes);
      // Increased spacing for better manual feel
      const d3Tree = d3.tree<NodeData>().nodeSize([80, 280]); 
      d3Tree(rootNode);

      const layoutNodes: any[] = [];
      const layoutLinks: any[] = [];

      rootNode.descendants().forEach((d) => {
        // Horizontal Tree: Swap X and Y
        const calculatedX = d.y!;
        const calculatedY = d.x!;
        
        layoutNodes.push({
          ...d.data,
          x: calculatedX,
          y: calculatedY
        });
      });

      rootNode.links().forEach((link) => {
        layoutLinks.push({
          source: { x: link.source.y!, y: link.source.x! },
          target: { x: link.target.y!, y: link.target.x! },
          sourceId: link.source.data.id,
          targetId: link.target.data.id
        });
      });

      return { nodes: layoutNodes, links: layoutLinks };
    } catch (error) {
      return { nodes: nodes, links: [] };
    }
  }, [nodes, layoutMode]);

  // 2. Freeform (Manual) Mode
  const freeformLayout = useMemo(() => {
    if (layoutMode !== LayoutMode.FREEFORM) return { nodes: [], links: [] };
    
    // Map edges to coordinate objects
    const links = edges.map(edge => {
      const source = nodes.find(n => n.id === edge.source);
      const target = nodes.find(n => n.id === edge.target);
      if (!source || !target) return null;
      return {
        source: { x: source.x || 0, y: source.y || 0 },
        target: { x: target.x || 0, y: target.y || 0 },
        sourceId: edge.source,
        targetId: edge.target,
        id: edge.id
      };
    }).filter(l => l !== null);

    const implicitLinks = nodes.filter(n => n.parentId).map(n => {
       const parent = nodes.find(p => p.id === n.parentId);
       if (!parent) return null;
       return {
         source: { x: parent.x || 0, y: parent.y || 0 },
         target: { x: n.x || 0, y: n.y || 0 },
         sourceId: parent.id,
         targetId: n.id
       }
    }).filter(l => l !== null);

    // Merge implicitly derived links with explicit edges if duplicates exist, 
    // but for highlighting logic, we need to match source/target pairs to the edge list.
    return { 
      nodes: nodes.map(n => ({...n, x: n.x || 0, y: n.y || 0})), 
      links: [...links, ...implicitLinks] 
    };
  }, [nodes, edges, layoutMode]);

  const displayNodes = layoutMode === LayoutMode.MINDMAP ? treeLayout.nodes : freeformLayout.nodes;
  const displayLinks = layoutMode === LayoutMode.MINDMAP ? treeLayout.links : freeformLayout.links;

  // -- Highlight Calculations --
  const { highlightedNodeIds, highlightedLinkKeys } = useMemo(() => {
    const hNodes = new Set<string>();
    const hLinks = new Set<string>(); // Stores "sourceId-targetId" keys

    if (selectedId) {
      // If a node is selected, highlight it, its neighbors, and connecting edges
      hNodes.add(selectedId);
      
      // Check all edges to find connections
      edges.forEach(edge => {
        let isConnected = false;
        if (edge.source === selectedId) {
          hNodes.add(edge.target);
          isConnected = true;
        } else if (edge.target === selectedId) {
          hNodes.add(edge.source);
          isConnected = true;
        }
        
        if (isConnected) {
          hLinks.add(`${edge.source}-${edge.target}`);
          hLinks.add(`${edge.target}-${edge.source}`); // Bi-directional lookup
        }
      });

      // Also check implicit parent-child relationships if they aren't in edges array explicitly (rare but possible in tree logic)
      nodes.forEach(n => {
         if (n.id === selectedId && n.parentId) {
             hNodes.add(n.parentId);
             hLinks.add(`${n.parentId}-${n.id}`);
             hLinks.add(`${n.id}-${n.parentId}`);
         }
         if (n.parentId === selectedId) {
             hNodes.add(n.id);
             hLinks.add(`${selectedId}-${n.id}`);
             hLinks.add(`${n.id}-${selectedId}`);
         }
      });

    } else if (activeEdgeId) {
      // If an edge is selected, highlight it and its two endpoints
      // Note: activeEdgeId might be a "synthetic" ID if we clicked an implicit link, 
      // but assuming we match by source/target for visual consistency.
      const edge = edges.find(e => e.id === activeEdgeId);
      if (edge) {
         hNodes.add(edge.source);
         hNodes.add(edge.target);
         hLinks.add(`${edge.source}-${edge.target}`);
         hLinks.add(`${edge.target}-${edge.source}`);
      }
    }

    return { highlightedNodeIds: hNodes, highlightedLinkKeys: hLinks };
  }, [selectedId, activeEdgeId, edges, nodes]);

  // -- Interaction --

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const scaleAmount = -e.deltaY * 0.001;
      setTransform(prev => ({
        ...prev,
        k: Math.min(Math.max(0.1, prev.k + scaleAmount), 3)
      }));
    } else {
      setTransform(prev => ({
        ...prev,
        x: prev.x - e.deltaX,
        y: prev.y - e.deltaY
      }));
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0 && !draggingNodeId) { 
        setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragStart) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setTransform(prev => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
      setDragStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = () => {
    setDragStart(null);
  };

  const handleLinkClick = (e: React.MouseEvent, sourceId: string, targetId: string) => {
    e.stopPropagation();
    // Find the edge ID corresponding to this connection
    const edge = edges.find(e => 
      (e.source === sourceId && e.target === targetId) || 
      (e.source === targetId && e.target === sourceId)
    );
    
    if (edge) {
      setActiveEdgeId(edge.id);
      onSelectNode(null); // Deselect nodes to focus on the trail
    }
  };

  // We need to keep a ref to displayNodes to use in the event handler closure
  const displayNodesRef = useRef(displayNodes);
  useEffect(() => { displayNodesRef.current = displayNodes; }, [displayNodes]);

  const bindDrag = (nodeId: string) => (e: React.MouseEvent) => {
    if (isPresentationMode) return;
    e.stopPropagation();

    // If in MindMap mode, we need to switch to Manual and commit current positions
    if (layoutMode === LayoutMode.MINDMAP) {
      onSwitchToManual(displayNodesRef.current);
    }
    
    setDraggingNodeId(nodeId);

    const startX = e.clientX;
    const startY = e.clientY;
    
    // Find node in the CURRENT display set (D3 or State)
    const node = displayNodesRef.current.find((n: any) => n.id === nodeId);
    const initialNodeX = node?.x || 0;
    const initialNodeY = node?.y || 0;

    const moveHandler = (moveEvent: MouseEvent) => {
      const dx = (moveEvent.clientX - startX) / transform.k;
      const dy = (moveEvent.clientY - startY) / transform.k;
      onUpdateNodePosition(nodeId, initialNodeX + dx, initialNodeY + dy);
    };

    const upHandler = () => {
      setDraggingNodeId(null);
      window.removeEventListener('mousemove', moveHandler);
      window.removeEventListener('mouseup', upHandler);
    };

    window.addEventListener('mousemove', moveHandler);
    window.addEventListener('mouseup', upHandler);
  };

  const generatePath = (link: any) => {
    const sx = link.source.x;
    const sy = link.source.y;
    const tx = link.target.x;
    const ty = link.target.y;

    if (layoutMode === LayoutMode.FREEFORM) {
      return `M${sx},${sy} L${tx},${ty}`;
    } else {
      return `M${sx},${sy} C${(sx + tx) / 2},${sy} ${(sx + tx) / 2},${ty} ${tx},${ty}`;
    }
  };

  return (
    <div 
      ref={containerRef}
      id="mindmap-canvas-container"
      className={`w-full h-full relative overflow-hidden ${isPresentationMode ? 'bg-[#020617]' : 'bg-transparent'} ${layoutMode === LayoutMode.FREEFORM ? 'cursor-default' : 'cursor-grab'}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={() => {
        onSelectNode(null);
        setActiveEdgeId(null);
      }}
    >
      {/* Background Grid Pattern */}
      {!isPresentationMode && (
        <div 
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(rgba(99, 102, 241, 0.15) 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
            transform: `translate(${transform.x % 24}px, ${transform.y % 24}px) scale(${transform.k})`
          }}
        />
      )}

      <div 
        className="absolute origin-top-left transition-transform duration-75 ease-linear"
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.k})`
        }}
      >
        {/* Links Layer */}
        <svg className="overflow-visible absolute top-0 left-0 pointer-events-none">
          <defs>
             <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="28" refY="3.5" orient="auto">
               <polygon points="0 0, 10 3.5, 0 7" fill="#64748b" />
             </marker>
             {/* Glowing Marker */}
             <marker id="arrowhead-glow" markerWidth="10" markerHeight="7" refX="28" refY="3.5" orient="auto">
               <polygon points="0 0, 10 3.5, 0 7" fill="#22d3ee" />
             </marker>
          </defs>
          {displayLinks.map((link: any, i: number) => {
             const isHighlighted = highlightedLinkKeys.has(`${link.sourceId}-${link.targetId}`);
             return (
              <React.Fragment key={i}>
                {/* Hit area for easier clicking */}
                <path
                  d={generatePath(link)}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="15"
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => handleLinkClick(e, link.sourceId, link.targetId)}
                />
                {/* Visible Path */}
                <path
                  d={generatePath(link)}
                  fill="none"
                  stroke={isHighlighted ? "#22d3ee" : (isPresentationMode ? '#475569' : '#64748b')}
                  strokeWidth={isHighlighted ? "3" : (isPresentationMode ? "3" : "2")}
                  markerEnd={layoutMode === LayoutMode.FREEFORM ? (isHighlighted ? "url(#arrowhead-glow)" : "url(#arrowhead)") : ""}
                  className={`pointer-events-none transition-all duration-300 ${isHighlighted ? 'opacity-100 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]' : 'opacity-60'}`}
                />
              </React.Fragment>
             );
          })}
        </svg>

        {/* Nodes Layer */}
        {displayNodes.map((node: any) => (
          <div key={node.id} onMouseDown={bindDrag(node.id)}>
            <MindMapNode
              data={node}
              x={node.x}
              y={node.y}
              isSelected={selectedId === node.id}
              isHighlighted={highlightedNodeIds.has(node.id) && selectedId !== node.id}
              isDragging={draggingNodeId === node.id}
              onSelect={onSelectNode}
              onUpdateText={onUpdateNode}
              onAddChild={onAddChild}
              onGenerateAI={onGenerateAI}
              isPresentationMode={isPresentationMode}
              layoutMode={layoutMode}
            />
          </div>
        ))}
      </div>
      
      {/* View Controls */}
      <div className="absolute bottom-6 right-6 flex flex-col gap-2 glass-panel p-2 rounded-lg shadow-lg z-50">
        <button 
          onClick={() => setTransform(t => ({...t, k: Math.min(3, t.k + 0.1)}))}
          className="p-2 hover:bg-white/10 rounded text-slate-300"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
        <button 
           onClick={() => setTransform(t => ({...t, k: Math.max(0.1, t.k - 0.1)}))}
           className="p-2 hover:bg-white/10 rounded text-slate-300"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
      </div>
    </div>
  );
};

export default MindMapCanvas;