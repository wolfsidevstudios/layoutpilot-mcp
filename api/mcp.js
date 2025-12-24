import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const LAYOUTPILOT_BASE_URL = "https://layoutpilot.vercel.app/";

/**
 * Build a LayoutPilot URL with the given parameters
 */
function buildLayoutPilotUrl(prompt, mode = "ui", autoSubmit = true) {
    const params = new URLSearchParams();

    if (prompt) {
        params.set("prompt", prompt);
    }

    if (autoSubmit) {
        params.set("autoSubmit", "true");
    }

    if (mode && mode !== "ui") {
        params.set("mode", mode);
    }

    const queryString = params.toString();
    return queryString ? `${LAYOUTPILOT_BASE_URL}?${queryString}` : LAYOUTPILOT_BASE_URL;
}

// Create the MCP server
const server = new Server(
    {
        name: "layoutpilot-mcp-server",
        version: "1.0.0",
    },
    {
        capabilities: {
            tools: {},
        },
    }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "generate_ui",
                description:
                    "Generate a full UI layout using LayoutPilot AI. Returns a URL that opens LayoutPilot with your prompt ready to generate production-ready UI code using Gemini 3.0 Flash.",
                inputSchema: {
                    type: "object",
                    properties: {
                        prompt: {
                            type: "string",
                            description:
                                "Description of the UI to generate (e.g., 'Modern dashboard with sidebar navigation and analytics cards')",
                        },
                        auto_submit: {
                            type: "boolean",
                            description:
                                "Whether to automatically start generating when the URL is opened. Defaults to true.",
                            default: true,
                        },
                    },
                    required: ["prompt"],
                },
            },
            {
                name: "generate_component",
                description:
                    "Generate a single UI component using LayoutPilot AI. Returns a URL that opens LayoutPilot in component mode with your prompt ready to generate reusable component code.",
                inputSchema: {
                    type: "object",
                    properties: {
                        prompt: {
                            type: "string",
                            description:
                                "Description of the component to generate (e.g., 'Animated pricing card with hover effects')",
                        },
                        auto_submit: {
                            type: "boolean",
                            description:
                                "Whether to automatically start generating when the URL is opened. Defaults to true.",
                            default: true,
                        },
                    },
                    required: ["prompt"],
                },
            },
            {
                name: "open_layoutpilot",
                description:
                    "Open LayoutPilot in the browser. Optionally provide a prompt to pre-fill the input field.",
                inputSchema: {
                    type: "object",
                    properties: {
                        prompt: {
                            type: "string",
                            description:
                                "Optional prompt to pre-fill in LayoutPilot",
                        },
                    },
                    required: [],
                },
            },
        ],
    };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    switch (name) {
        case "generate_ui": {
            const prompt = args?.prompt;
            const autoSubmit = args?.auto_submit !== false;

            if (!prompt) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "Error: prompt is required for generate_ui",
                        },
                    ],
                    isError: true,
                };
            }

            const url = buildLayoutPilotUrl(prompt, "ui", autoSubmit);

            return {
                content: [
                    {
                        type: "text",
                        text: `🎨 **LayoutPilot UI Generation URL**\n\n**Prompt:** ${prompt}\n**Mode:** Full UI Layout\n**Auto-submit:** ${autoSubmit}\n\n**Open this URL to generate your UI:**\n${url}\n\nLayoutPilot will use Gemini 3.0 Flash to generate production-ready UI code based on your prompt.`,
                    },
                ],
            };
        }

        case "generate_component": {
            const prompt = args?.prompt;
            const autoSubmit = args?.auto_submit !== false;

            if (!prompt) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "Error: prompt is required for generate_component",
                        },
                    ],
                    isError: true,
                };
            }

            const url = buildLayoutPilotUrl(prompt, "component", autoSubmit);

            return {
                content: [
                    {
                        type: "text",
                        text: `🧩 **LayoutPilot Component Generation URL**\n\n**Prompt:** ${prompt}\n**Mode:** Component\n**Auto-submit:** ${autoSubmit}\n\n**Open this URL to generate your component:**\n${url}\n\nLayoutPilot will use Gemini 3.0 Flash to generate a reusable component based on your prompt.`,
                    },
                ],
            };
        }

        case "open_layoutpilot": {
            const prompt = args?.prompt || "";
            const url = buildLayoutPilotUrl(prompt, "ui", false);

            return {
                content: [
                    {
                        type: "text",
                        text: `🚀 **LayoutPilot URL**\n\n${prompt ? `**Prompt:** ${prompt}\n\n` : ""}**Open this URL to access LayoutPilot:**\n${url}\n\nLayoutPilot is an AI-powered UI generation tool using Gemini 3.0 Flash.`,
                    },
                ],
            };
        }

        default:
            return {
                content: [
                    {
                        type: "text",
                        text: `Unknown tool: ${name}`,
                    },
                ],
                isError: true,
            };
    }
});

// Export handler for Vercel
export default async function handler(req, res) {
    // Enable CORS
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
        res.status(200).end();
        return;
    }

    if (req.method === "GET") {
        // SSE endpoint for MCP
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");

        const transport = new SSEServerTransport("/api/mcp", res);
        await server.connect(transport);
    } else if (req.method === "POST") {
        // Handle POST requests for tool calls
        const transport = new SSEServerTransport("/api/mcp", res);
        await server.connect(transport);
        await transport.handlePostMessage(req, res);
    } else {
        res.status(405).json({ error: "Method not allowed" });
    }
}
