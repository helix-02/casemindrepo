import React, { useEffect, useState } from 'react';
import { db, auth } from '../firebase';
import { collection, addDoc, query, where, onSnapshot, deleteDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { ProjectMetadata } from '../types';
import { BrainCircuit, Plus, FolderOpen, Trash2, Clock, FileText, Sun, Moon, LogOut, Settings } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { SettingsModal } from './SettingsModal';

interface DashboardProps {
  onOpenProject: (projectId: string) => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onOpenProject, isDarkMode, onToggleTheme }) => {
  const [projects, setProjects] = useState<ProjectMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) return;
    
    const q = query(collection(db, `users/${auth.currentUser.uid}/projects`));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const projs: ProjectMetadata[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as ProjectMetadata));
      
      // Sort by updated descending
      projs.sort((a, b) => b.updatedAt - a.updatedAt);
      setProjects(projs);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleCreateProject = async () => {
    if (!auth.currentUser) return;
    setIsCreating(true);
    
    try {
      const newProject = {
        name: `Untitled Case #${Math.floor(Math.random() * 1000)}`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        nodeCount: 1,
        // Initial state for a new project
        nodes: [{ 
          id: 'root', 
          parentId: null, 
          text: 'Central Case', 
          type: 'ROOT', 
          shape: 'ROUNDED',
          status: 'VERIFIED',
          confidence: 'HIGH',
          date: new Date().toISOString().split('T')[0],
          comments: [],
          x: 0,
          y: 0 
        }],
        edges: [],
        layoutMode: 'MINDMAP',
        chatHistory: []
      };

      const docRef = await addDoc(collection(db, `users/${auth.currentUser.uid}/projects`), newProject);
      onOpenProject(docRef.id);
    } catch (error) {
      console.error("Error creating project:", error);
      setIsCreating(false);
    }
  };

  const handleDeleteProject = async (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this case file?")) return;
    
    try {
      if (auth.currentUser) {
        await deleteDoc(doc(db, `users/${auth.currentUser.uid}/projects`, projectId));
      }
    } catch (error) {
      console.error("Error deleting project:", error);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-[#020617] transition-colors duration-300">
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-violet-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 border border-white/10">
               <BrainCircuit size={22} />
             </div>
             <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">CaseMind</h1>
          </div>

          <div className="flex items-center gap-4">
             <button 
               onClick={() => setIsSettingsOpen(true)}
               className="p-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
               title="API Settings"
             >
               <Settings size={20} />
             </button>
             <button 
               onClick={onToggleTheme}
               className="p-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
             >
               {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
             </button>
             <button 
               onClick={() => signOut(auth)}
               className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 dark:hover:bg-slate-750 transition-colors text-sm"
             >
               <LogOut size={16} /> Sign Out
             </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">Case Directory</h2>
            <p className="text-slate-500 dark:text-slate-400">Manage your active investigations and archives.</p>
          </div>
          <button 
            onClick={handleCreateProject}
            disabled={isCreating}
            className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-lg shadow-indigo-500/25 transition-all transform hover:scale-105"
          >
            {isCreating ? <Clock className="animate-spin" size={20}/> : <Plus size={20} />}
            New Investigation
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64 text-slate-400">
            <Clock className="animate-spin mr-2" /> Loading cases...
          </div>
        ) : projects.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-16 text-center">
            <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-6 text-slate-400">
               <FolderOpen size={40} />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">No cases found</h3>
            <p className="text-slate-500 dark:text-slate-400 mb-8 max-w-md mx-auto">Start a new investigation to begin mapping out suspects, evidence, and leads.</p>
            <button 
              onClick={handleCreateProject}
              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
            >
              Create your first case
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map(project => (
              <div 
                key={project.id}
                onClick={() => onOpenProject(project.id)}
                className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 hover:shadow-xl hover:border-indigo-500/30 dark:hover:border-indigo-500/50 transition-all cursor-pointer relative overflow-hidden"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    <FileText size={24} />
                  </div>
                  <button 
                    onClick={(e) => handleDeleteProject(e, project.id)}
                    className="p-2 text-slate-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                    title="Delete Case"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2 truncate pr-4">{project.name}</h3>
                
                <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mb-4">
                  <span className="flex items-center gap-1">
                    <Clock size={12} /> {new Date(project.updatedAt).toLocaleDateString()}
                  </span>
                  <span>•</span>
                  <span>{project.nodeCount || 1} Nodes</span>
                </div>

                <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                   <div className="w-1/3 h-full bg-indigo-500 rounded-full"></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};