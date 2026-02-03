import { GoogleGenAI, Type, Schema } from "@google/genai";
import { NodeType, NodeData, ChatMessage } from '../types';

// Helper to safely get env variable without crashing in browser
const getEnvApiKey = () => {
  try {
    // @ts-ignore
    return typeof process !== 'undefined' ? process.env?.API_KEY : undefined;
  } catch {
    return undefined;
  }
};

// Check if API key exists in storage or env
export const hasApiKey = (): boolean => {
  return !!(localStorage.getItem('case_mind_api_key') || getEnvApiKey());
};

const getAiClient = () => {
  // Prioritize local storage key, fallback to env (if available during build)
  const apiKey = localStorage.getItem('case_mind_api_key') || getEnvApiKey();
  
  if (!apiKey) {
    console.warn("Gemini API Key is missing. Please set it in Settings.");
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export const generateSubNodes = async (
  currentNode: NodeData,
  allNodes: NodeData[]
): Promise<{ text: string; type: NodeType; notes?: string }[]> => {
  const ai = getAiClient();
  if (!ai) throw new Error("API Key Missing");

  // Create a more focused context summary
  const contextList = allNodes.slice(0, 15).map(n => `- [${n.type}] ${n.text}`).join('\n');
  
  const prompt = `
    Role: Senior Lead Investigator.
    Tone: Gritty, direct, concise. No fluff. No "AI assistant" politeness.
    
    Context:
    ${contextList}

    Task: We are investigating "${currentNode.text}" (${currentNode.type}). 
    Generate 3-5 specific, high-value investigation steps or leads derived strictly from this node.

    Constraints:
    1. Node 'text' MUST be short (max 6 words). Punchy labels.
    2. 'notes' must be actionable directives. (e.g., "Check bank records for May 12th", not "It might be useful to check...")
    3. Do NOT provide generic advice like "Interview witnesses". Be specific: "Interview [Name] re: Alibi".
    4. If it's a Suspect, suggest checking Alibis, Motives, or Connections.
    5. If it's Evidence, suggest Forensics, Chain of Custody, or Origins.
    
    Return strictly JSON.
  `;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      suggestions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING, description: "Short, punchy label (max 6 words)." },
            type: { 
              type: Type.STRING, 
              enum: [NodeType.SUSPECT, NodeType.EVIDENCE, NodeType.LEAD, NodeType.LOCATION, NodeType.NOTE],
              description: "The category of the node"
            },
            notes: { type: Type.STRING, description: "Direct, actionable investigative task." }
          },
          required: ["text", "type"]
        }
      }
    },
    required: ["suggestions"]
  };

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
      }
    });

    const result = JSON.parse(response.text || '{ "suggestions": [] }');
    return result.suggestions;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return [];
  }
};

export const analyzeFileAndGenerateNodes = async (
  parentText: string,
  file: { mimeType: string; data: string }
): Promise<{ text: string; type: NodeType; notes: string }[]> => {
  const ai = getAiClient();
  if (!ai) throw new Error("API Key Missing");

  const prompt = `
    Role: Forensic Data Analyst.
    Task: Extract hard data points from this file to add to our investigation board under "${parentText}".
    
    Do NOT summarize the file. Extract specific ENTITIES:
    - Names of people (Suspects)
    - Specific locations (Locations)
    - Times/Dates (Evidence)
    - Key contradictions or unique objects (Leads)

    Constraints:
    - Node titles must be the specific entity name (e.g. "John Doe", "Glock 19", "22:00 PM").
    - Do not use generic titles like "Suspect Mentioned" or "Time Found".
    - Keep notes purely factual.
  `;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      findings: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING, description: "The specific entity name or fact." },
            type: { 
              type: Type.STRING, 
              enum: [NodeType.SUSPECT, NodeType.EVIDENCE, NodeType.LEAD, NodeType.LOCATION, NodeType.NOTE],
            },
            notes: { type: Type.STRING, description: "Source context from the file." }
          },
          required: ["text", "type", "notes"]
        }
      }
    },
    required: ["findings"]
  };

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { mimeType: file.mimeType, data: file.data } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
      }
    });

    const result = JSON.parse(response.text || '{ "findings": [] }');
    return result.findings;
  } catch (error) {
    console.error("Gemini File Analysis Error:", error);
    return [];
  }
};

export const chatWithCase = async (
  history: ChatMessage[],
  contextNodes: NodeData[],
  newMessage: string
): Promise<string> => {
  const ai = getAiClient();
  if (!ai) return "Please configure your Gemini API Key in Settings to enable AI features.";

  // Summarize context to fit in prompt efficiently
  const nodeContext = contextNodes.map(n => `[${n.type}] ${n.text}: ${n.notes || 'No details'}`).join('\n');

  const systemInstruction = `
    You are CaseMind, a veteran detective partner. 
    You are cynical, sharp, and focused purely on the facts.
    
    Your Case File (Context):
    ${nodeContext}

    Guidelines:
    1. BE BRIEF. Respond in 2-3 sentences max unless asked for a deep dive.
    2. BE DIRECT. Do not start with "Based on the information provided..." or "As an AI...". Just say the answer.
    3. CONNECT DOTS. Point out contradictions in the context.
    4. Speak like a colleague in the precinct, not a customer support agent.
  `;

  const recentHistory = history.slice(-6).map(h => `${h.role === 'user' ? 'Investigator' : 'CaseMind'}: ${h.text}`).join('\n');

  const fullPrompt = `
    ${systemInstruction}

    Recent Chat History:
    ${recentHistory}

    Investigator: ${newMessage}
    CaseMind:
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: fullPrompt,
    });
    return response.text || "I couldn't process that request.";
  } catch (error) {
    console.error("Chat Error:", error);
    return "Error communicating with AI agent. Please check your API Key.";
  }
};