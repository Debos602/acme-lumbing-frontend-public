import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { unstable_batchedUpdates } from "react-dom";
import {
    Box,
    Typography,
    List,
    ListItem,
    ListItemButton,
    ListItemText,
    Button,
    ListItemIcon,
    Avatar,
    Divider,
    IconButton,
    Badge,
    CircularProgress,
    Skeleton,
    Backdrop,
    ButtonBase,
    TextField,
    InputAdornment,
    Switch,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import PageHeader from "../components/common/PageHeader";
import AIChat from "../components/ai-assistant/AIChat";
import {
    getConversations,
    updateUserProfile,
    getConversationMessages
    // createConversation, // Commented out - create conversation functionality disabled
} from "../services/api";
import { useSocket } from "../contexts/SocketContext";
import { useAuth } from "../hooks/useAuth"; // Corrected import path for useAuth
import { useSearchParams, useNavigate } from "react-router-dom"; // Import useNavigate
import InfiniteScroll from "react-infinite-scroll-component"; // Import InfiniteScroll

// BOT_CONTACT_ID will now come from AuthContext

const AIAssistantPage = () => {
    const navigate = useNavigate(); // Initialize useNavigate
    const [searchParams] = useSearchParams();
    const contactId = searchParams.get("contactId");
    const contactName = searchParams.get("contactName");
    const conversationId = searchParams.get("conversationId"); // This is the initial, temporary ID
    const { user, loading: authLoading, updateUserData } = useAuth(); // Get user and auth loading state + updater
    const [conversations, setConversations] = useState([]);
    const [botContactConversation, setBotContactConversation] = useState(null); // New state for bot contact
    const [activeConversation, setActiveConversation] = useState(null);
    const [unreadCounts, setUnreadCounts] = useState({});
    const [isConversationListVisible, setConversationListVisible] = useState(true);
    const { isConnected } = useSocket();
    const [conversationsLoading, setConversationsLoading] = useState(false); // Used for the InfiniteScroll loader
    const [isInitialLoading, setIsInitialLoading] = useState(true); // New state for initial full-list loading
    const [currentPage, setCurrentPage] = useState(1);
    const [hasMoreConversations, setHasMoreConversations] = useState(true);
    const [totalConversations, setTotalConversations] = useState(0);
    const CONVERSATIONS_PER_PAGE = 15; // Define a constant for items per page

    // Search state
    const [searchQuery, setSearchQuery] = useState("");
    const [searchLoading, setSearchLoading] = useState(false);

// AI master toggle state (represents the DB field ai_master_shutoff)
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiToggleLoading, setAiToggleLoading] = useState(false);
  const aiToggleInFlight = useRef(false);

  // Helper to extract aiMasterShutoff value from various user shapes
  const getAiMasterShutoffFromUser = (u) => {
    if (!u) return undefined;
    // Direct camelCase
    if (typeof u.aiMasterShutoff === "boolean") return u.aiMasterShutoff;
    // Direct snake_case
    if (typeof u.ai_master_shutoff === "boolean") return u.ai_master_shutoff;
    // Nested shapes: u.data.user
    if (u.data && u.data.user) {
      const nu = u.data.user;
      if (typeof nu.aiMasterShutoff === "boolean") return nu.aiMasterShutoff;
      if (typeof nu.ai_master_shutoff === "boolean")
        return nu.ai_master_shutoff;
    }
    // fallback undefined
    return undefined;
  };

    // const [newConversationLoading, setNewConversationLoading] = useState(false); // Commented out - not needed when create functionality is disabled

    useEffect(() => {
    // Keep local aiEnabled state in sync with user profile.
    // Use helper that checks multiple shapes (camelCase and snake_case).
    const shutoff = getAiMasterShutoffFromUser(user);
    if (typeof shutoff === "boolean") {
      // Direct mapping: DB ai_master_shutoff true -> toggle ON
      setAiEnabled(Boolean(shutoff));
    } else {
      // If unknown, default to OFF (false)
      setAiEnabled(false);
    }
  }, [
    user?.aiMasterShutoff,
    user?.ai_master_shutoff,
    user?.data?.user?.aiMasterShutoff,
    user?.data?.user?.ai_master_shutoff,
  ]);

  // Handler to toggle AI assistant for the authenticated user
  const handleAiToggleChange = async (event) => {
    // Prevent header click navigation when toggling
    event.stopPropagation?.();

    const newEnabled = event.target.checked;
    // If a toggle update is already in flight, ignore additional toggles
    if (aiToggleInFlight.current) {
      // Revert optimistic UI change and return
      setAiEnabled(!newEnabled);
      return;
    }
    aiToggleInFlight.current = true;
    // Optimistic update
    setAiEnabled(newEnabled);
    setAiToggleLoading(true);

    try {
      // Backend expects snake_case field. Write the toggle value directly to ai_master_shutoff
      const payload = { ai_master_shutoff: newEnabled };
      const res = await updateUserProfile(payload);
      // updateUserProfile returns response.data (with success + data)
      if (res && res.success) {
        // Normalize possible shapes: res.data could be the user, or res.data.user
        let updatedRaw = res.data;
        if (!updatedRaw && res.user) updatedRaw = res.user;
        if (updatedRaw && updatedRaw.user) updatedRaw = updatedRaw.user;

        // Merge with existing user to avoid dropping important fields like botContactId
        const merged =
          user && updatedRaw ? { ...user, ...updatedRaw } : updatedRaw || user;

        if (updateUserData && merged) {
          updateUserData(merged);
        }
        // Ensure UI matches actual stored value from backend
        const actualShutoff = getAiMasterShutoffFromUser(merged);
        if (typeof actualShutoff === "boolean") {
          setAiEnabled(Boolean(actualShutoff));
        }
      } else {
        // Revert on unexpected response
        setAiEnabled(!newEnabled);
      }
    } catch (err) {
      console.error("Failed to update AI master shutoff:", err);
      // Revert on error
      setAiEnabled(!newEnabled);
    } finally {
      setAiToggleLoading(false);
      aiToggleInFlight.current = false;
    }
  };

    const showConversationList = () => setConversationListVisible(true);
    const hideConversationList = () => setConversationListVisible(false);

    // useEffect(() => {
    //     hideConversationList();
    // }, [activeConversation]);

    const fetchAllConversations = useCallback(
        async (
            currentBotContactId,
            pageToFetch = 1,
            limitToFetch = CONVERSATIONS_PER_PAGE,
            searchTerm = ""
        ) => {
            console.log("🔍 fetchAllConversations called with:", {
                currentBotContactId,
                pageToFetch,
                limitToFetch,
                searchTerm,
            });

            if (!currentBotContactId) {
                console.warn("⚠️ Bot Contact ID not available yet. Skipping conversation load.");
                if (pageToFetch === 1) {
                    unstable_batchedUpdates(() => {
                        setConversations([]);
                        setActiveConversation(null);
                        setHasMoreConversations(false);
                        setTotalConversations(0);
                    });
                }
                return;
            }

            if (pageToFetch === 1) setIsInitialLoading(true);
            if (searchTerm && pageToFetch === 1) setSearchLoading(true);
            setConversationsLoading(true);

            try {
                console.log("📡 Fetching conversations:", {
                    page: pageToFetch,
                    limit: limitToFetch,
                    search: searchTerm.trim(),
                });

                // Run API calls in parallel
                // Skip findOrCreateConversation if contactId matches the bot
                const shouldFetchSpecificConvo = contactId && contactId !== currentBotContactId;

                const [res, matchedConvo] = await Promise.all([
                    getConversations({
                        page: pageToFetch,
                        limit: limitToFetch,
                        includeLastMessage: true,
                        search: searchTerm.trim(),
                    }),
                    shouldFetchSpecificConvo ? findOrCreateConversation(contactId) : null,
                ]);

                const apiConvos = res?.data?.conversations || [];
                const pagination = res?.data?.pagination;

                let botConvo = null;
                let otherConvos = apiConvos;

                /** 🧠 Handle bot conversation on first page */
                if (pageToFetch === 1) {
                    botConvo = apiConvos.find(
                        (convo) => convo.contactId === currentBotContactId
                    );

                    const botContactName = botConvo?.contactName || "Alli";

                    if (botConvo) {
                        botConvo.contactName = botContactName;
                        otherConvos = apiConvos.filter(
                            (convo) => convo.contactId !== currentBotContactId
                        );
                    } else if (
                        !searchTerm ||
                        botContactName.toLowerCase().includes(searchTerm.toLowerCase())
                    ) {
                        botConvo = {
                            contactId: currentBotContactId,
                            contactName: botContactName,
                            lastMessage: null,
                            estimateId: null,
                        };
                    }

                    setBotContactConversation(botConvo);
                }

                /** 🧩 Merge fetched + matched conversation */
                setConversations((prev) => {
                    const base = pageToFetch === 1 ? otherConvos : [...prev, ...otherConvos];
                    
                    // Don't add bot contact to regular conversations
                    if (contactId === currentBotContactId) {
                        return base;
                    }
                    
                    const exists = base.some((c) => c.contactId === contactId);

                    if (exists) {
                        const matched = base.find((c) => c.contactId === contactId);
                        const rest = base.filter((c) => c.contactId !== contactId);
                        return [matched, ...rest];
                    } else if (matchedConvo) {
                        // ✅ Insert the matched convo if it doesn't exist yet
                        return [matchedConvo, ...base];
                    }

                    return base;
                });

                unstable_batchedUpdates(() => {
                    setHasMoreConversations(pagination?.hasNextPage || false);
                    setTotalConversations(pagination?.totalItems || 0);
                    setCurrentPage(pageToFetch);
                });

                /** 🧭 Determine which conversation to activate */
                if (pageToFetch === 1) {
                    let conversationToActivate = null;

                    // 1️⃣ URL parameters
                    if (contactId && conversationId) {
                        conversationToActivate =
                            apiConvos.find(
                                (convo) =>
                                    convo.contactId === contactId &&
                                    convo.id === conversationId
                            ) ||
                            (contactId === currentBotContactId ? botConvo : null);

                        // If still not found, create temp conversation
                        if (
                            !conversationToActivate &&
                            contactId !== currentBotContactId
                        ) {
                            conversationToActivate =
                                matchedConvo || {
                                    contactId,
                                    contactName,
                                    id: conversationId,
                                    lastMessage: null,
                                    estimateId: null,
                                };

                            // Ensure it’s in the list
                            setConversations((prev) => {
                                const exists = prev.some(
                                    (c) => c.contactId === contactId
                                );
                                return exists
                                    ? prev
                                    : [conversationToActivate, ...prev];
                            });
                        }
                    }
                    // 2️⃣ Contact ID only
                    else if (contactId) {
                        conversationToActivate =
                            matchedConvo ||
                            (contactId === currentBotContactId ? botConvo : null) ||
                            apiConvos.find((c) => c.contactId === contactId);
                    }
                    // 3️⃣ Default to bot or first convo
                    else {
                        conversationToActivate = botConvo || otherConvos[0] || null;
                    }

                    if (conversationToActivate) setActiveConversation(conversationToActivate);
                }
            } catch (error) {
                console.error("❌ Error loading conversations:", error);

                if (pageToFetch === 1) {
                    const localAlliConversation = {
                        contactId: currentBotContactId,
                        contactName: "Alli",
                        lastMessage: null,
                        estimateId: null,
                    };

                    unstable_batchedUpdates(() => {
                        setBotContactConversation(localAlliConversation);
                        setConversations([]);
                        setActiveConversation(localAlliConversation);
                        setHasMoreConversations(false);
                        setTotalConversations(1);
                    });
                }
            } finally {
                unstable_batchedUpdates(() => {
                    setConversationsLoading(false);
                    setSearchLoading(false);
                    if (pageToFetch === 1) setIsInitialLoading(false);
                });
            }
        },
        [] // Avoid unnecessary reruns
    );

    // Derive botId from user and memoize it so unrelated user updates don't retrigger loads
  const botId = useMemo(() => {
    if (!user) return null;
    if (user.botContactId) return user.botContactId;
    if (user.data && user.data.user && user.data.user.botContactId)
      return user.data.user.botContactId;
    return null;
  }, [user?.botContactId, user?.data?.user?.botContactId]);

  // Track previous botId to avoid clearing conversations when botId briefly becomes null
  const prevBotIdRef = useRef(undefined);
    // ✅ Helper for missing conversation
    const findOrCreateConversation = async (contactId) => {
        if (!contactId) return null;

        const tempConversation = {
            contactId,
            contactName: contactName,
            lastMessage: null,
        };

        try {
            const res = await getConversationMessages(contactId, 1, 1);
            const hasMessages = res?.success && res?.data?.length > 0;
            if (!hasMessages) return tempConversation;

            const msg = res.data[0];
            return {
                contactId: msg.contact.id,
                contactName: msg.contact.name,
                lastMessage: {
                    id: msg.id,
                    message: msg.message,
                    senderType: msg.senderType,
                    createdAt: msg.createdAt,
                },
            };
        } catch (err) {
            console.warn("findOrCreateConversation failed:", err);
            return tempConversation;
        }
    };



    // Debounced search effect
    useEffect(() => {
        const getBotContactIdFromUser = () => {
            if (user) {
                if (user.botContactId) {
                    return user.botContactId;
                } else if (
                    user.data &&
                    user.data.user &&
                    user.data.user.botContactId
                ) {
                    return user.data.user.botContactId;
                }
            }
            return null;
        };

        const botId = getBotContactIdFromUser();

        // DEBUG: Log search effect trigger
        console.log("🔍 Search effect triggered:", {
            searchQuery,
            authLoading,
            botId,
        });

        if (!authLoading && botId) {
            const timeoutId = setTimeout(() => {
                console.log("⏰ Debounced search executing:", { searchQuery });
                fetchAllConversations(botId, 1, CONVERSATIONS_PER_PAGE, searchQuery);
            }, 1000); // 300ms debounce

            return () => {
                console.log("🚫 Clearing search timeout");
                clearTimeout(timeoutId);
            };
        }
    }, [searchQuery, authLoading, botId, fetchAllConversations]);

    useEffect(() => {
    if (!authLoading && !searchQuery) {
      if (botId) {
        fetchAllConversations(botId, 1, CONVERSATIONS_PER_PAGE);
      } else {
        // Only fetch with null on initial mount (when prevBotIdRef is still undefined).
        // If botId was previously present, skip to avoid clearing existing conversations when toggling user fields.
        if (prevBotIdRef.current === undefined) {
          console.warn(
            "Bot Contact ID not found on initial load — fetching default conversations"
          );
          fetchAllConversations(null, 1, CONVERSATIONS_PER_PAGE);
        } else {
          console.log(
            "Skipping conversation reload because botId temporarily unavailable"
          );
        }
      }
    }
    // update prevBotId for next run
    prevBotIdRef.current = botId;
  }, [authLoading, botId, fetchAllConversations, searchQuery]);

    const fetchMoreConversations = () => {
    if (hasMoreConversations && !conversationsLoading && botId) {
      fetchAllConversations(
        botId,
        currentPage + 1,
        CONVERSATIONS_PER_PAGE,
        searchQuery
      );
    }
  };

    const handleConversationSaved = useCallback(
        (savedContactId, newConversationId) => {
            setConversations((prevConversations) =>
                prevConversations.map((convo) =>
                    convo.contactId === savedContactId &&
                    convo.id === conversationId // Match by contactId and the initial temporary ID
                        ? { ...convo, id: newConversationId } // Update with the new backend ID
                        : convo
                )
            );
            // Also update the active conversation if it's the one that was just saved
            setActiveConversation((prevActive) =>
                prevActive?.contactId === savedContactId &&
                prevActive?.id === conversationId
                    ? { ...prevActive, id: newConversationId }
                    : prevActive
            );
        },
        [conversationId]
    ); // Depend on conversationId from URL to correctly identify the temporary one

    const selectConversation = (contactId, conversationId) => {
        let selected = null;
        if (
            botContactConversation &&
            contactId === botContactConversation.contactId
        ) {
            selected = botContactConversation;
        } else {
            selected = conversations.find((c) => c.contactId === contactId);
        }
        setActiveConversation(selected);
        hideConversationList();

        // Update URL parameters - FIXED: Always update URL when selecting a conversation
        if (selected) {
            const urlParams = new URLSearchParams();
            urlParams.set('contactId', selected.contactId);
            urlParams.set('contactName', selected.contactName || '');
            if (selected.id) {
                urlParams.set('conversationId', selected.id);
            }
            navigate(`/ai-assistant?${urlParams.toString()}`, { replace: true });
        } else {
            // If no conversation is selected, clear the URL parameters
            navigate("/ai-assistant", { replace: true });
        }

        setUnreadCounts((prevCounts) => ({
            ...prevCounts,
            [contactId]: 0,
        }));
    };

    // Search handlers
    const handleSearchChange = (event) => {
        setSearchQuery(event.target.value);
    };

    const handleClearSearch = () => {
        setSearchQuery("");
    };

    // COMMENTED OUT - Create conversation functionality disabled
    // const createNewConversationHandler = async () => {
    //     setNewConversationLoading(true);
    //     try {
    //         const payload = {
    //             message: activeConversation?.lastMessage?.message,
    //             contactId: activeConversation?.contactId,
    //             estimateId: activeConversation?.estimateId,
    //             userId: activeConversation?.lastMessage?.userId,
    //         };

    //         const response = await createConversation(
    //             payload.message,
    //             payload.contactId,
    //             payload.estimateId
    //         );

    //         if (response?.data) {
    //             const newConversation = response.data;
    //             setConversations((prev) => [...prev, newConversation]);
    //             setActiveConversation(newConversation);
    //             return newConversation;
    //         } else {
    //             throw new Error("Invalid response format from API");
    //         }
    //     } catch (error) {
    //         console.error("Error creating new conversation:", error);
    //         throw error;
    //     } finally {
    //         setNewConversationLoading(false);
    //     }
    // };

    const formatMessageTime = (isoString) => {
        if (!isoString) return "now";

        const date = new Date(isoString);
        const now = new Date();
        const diffMs = now - date;
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHr = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHr / 24);
        const diffWeek = Math.floor(diffDay / 7);

        if (diffSec < 60) return "now";
        if (diffMin < 60) return `${diffMin}m ago`;
        if (diffHr < 24) {
        return date.toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
        });
        }
        if (diffDay === 1) return "yesterday";
        if (diffDay < 7) return `${diffDay} days ago`;
        if (diffWeek === 1) return "1 week ago";
        if (diffWeek < 4) return `${diffWeek} weeks ago`;

        // Fallback to date
        return date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
        });
    };
    
    // Show main loading backdrop while auth is loading

    if (authLoading) {
        return (
            <Box>
                <PageHeader title="AI Assistant" />
                <Backdrop
                    sx={{
                        color: "#fff",
                        zIndex: (theme) => theme.zIndex.drawer + 1,
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(255, 255, 255, 0.8)",
                    }}
                    open={true}
                >
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                        }}
                    >
                        <CircularProgress color="primary" />
                        <Typography variant="body1" color="primary">
                            Loading AI Assistant...
                        </Typography>
                    </Box>
                </Backdrop>
            </Box>
        );
    }

    return (
        <Box sx={{ display: "flex", flexDirection: "column", height: "calc(100vh - 120px)" }}>
            {/* <PageHeader title="AI Assistant" /> */}
            <Box
                sx={{
                    display: "flex",
                    flexDirection: { xs: "column", md: "row" },
                    flexGrow: 1, // This will make it take all remaining vertical space
                    borderRadius: 2,
                    boxShadow: 1,
                    overflow: "hidden", // To contain children's scrollbars if any
                }}
            >
                {/* Sidebar */}
                <Box
                    sx={{
                        // Responsive widths for specific tablet devices
                        width: {
                            // sm: 300, // iPad Air (768px+)
                            // md: 350, // iPad Pro, Surface Pro (1024px+)
                            lg: 280, // Desktop
                            xl: 240, // Large desktop
                        },
                        minWidth: {
                            // sm: 300,
                            // md: 350,
                            lg: 280,
                            xl: 240,
                        },
                        maxWidth: {
                            // sm: 300,
                            // md: 350,
                            lg: 280,
                            xl: 240,
                        },
                        height: "100%", // This will be 100% of the flex-grown parent
                        bgcolor: "background.paper",
                        borderRight: 1,
                        borderColor: "divider",
                        display: {
                            xs: isConversationListVisible ? "flex" : "none",
                            sm: isConversationListVisible ? "flex" : "none",
                            md: isConversationListVisible ? "flex" : "none",
                            lg: "flex",
                        },
                        flexDirection: "column",
                        overflow: "hidden", // Remove scrollbar from tab view
                    }}
                    id="conversation-list-scrollable-div" // ID for InfiniteScroll
                >
                     <Box
                         sx={{
                          p: { xs: 2, sm: 2.5, md: 3, lg: 2 },
                           flexShrink: 0,
                         }}
                     >
                    {/* Fixed header - two lines: title (first row) and toggle (second row) */}
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 0.5,
              }}
            >
              {/* First row: title */}
              <Typography
                variant="h6"
                gutterBottom={false}
                sx={{
                  m: 0,
                  lineHeight: 1,
                  fontSize: {
                    xs: "1.25rem",
                    sm: "1.35rem",
                    md: "1.45rem",
                    lg: "1.25rem",
                  },
                  fontWeight: 600,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                Conversations
              </Typography>

              {/* Second row: toggle aligned right. Keep it outside any clickable ButtonBase */}
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "flex-start",
                  alignItems: "center",
                  width: "100%",
                }}
              >
                <Switch
                  checked={aiEnabled}
                  onChange={handleAiToggleChange}
                  disabled={aiToggleLoading}
                  color="primary"
                  size="small"
                  onClick={(e) => e.stopPropagation()}
                />
                <Typography
                  component="div"
                  sx={{
                    ml: 1,
                    fontSize: { xs: "0.95rem", sm: "0.95rem" },
                    fontWeight: 500,
                    color: "text.primary",
                    lineHeight: 1,
                    flex: "1 1 auto",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {aiToggleLoading
                    ? "Saving..."
                    : aiEnabled
                    ? "Master AI On"
                    : "Master AI Off"}
                </Typography>
              </Box>
            </Box>
                        {/* COMMENTED OUT - Create conversation functionality disabled */}
                        {/* <Button
                            variant="outlined"
                            fullWidth
                            startIcon={newConversationLoading ? <CircularProgress size={16} /> : <AddIcon />}
                            onClick={createNewConversationHandler}
                            disabled={newConversationLoading}
                        >
                            {newConversationLoading ? "Creating..." : "New Conversation"}
                        </Button> */}
                    </Box>
                    <Divider />

                    {/* Search Bar */}
                    <Box
                        sx={{
                            p: { xs: 1, sm: 1.5, md: 2, lg: 1 },
                            borderBottom: "1px solid rgb(234, 234, 234)",
                            flexShrink: 0,
                        }}
                    >
                        <TextField
                            fullWidth
                            size="small"
                            placeholder="Search conversations..."
                            value={searchQuery}
                            onChange={handleSearchChange}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon color="action" />
                                    </InputAdornment>
                                ),
                                endAdornment: searchQuery && (
                                    <InputAdornment position="end">
                                        <IconButton
                                            size="small"
                                            onClick={handleClearSearch}
                                            edge="end"
                                        >
                                            <ClearIcon />
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            }}
                            sx={{
                                "& .MuiOutlinedInput-root": {
                                    "& fieldset": {
                                        borderColor: "divider",
                                    },
                                    "&:hover fieldset": {
                                        borderColor: "primary.main",
                                    },
                                    "&.Mui-focused fieldset": {
                                        borderColor: "primary.main",
                                    },
                                },
                                "& .MuiInputBase-input": {
                                    fontSize: {
                                        xs: "0.875rem",
                                        sm: "0.95rem", // iPad Air
                                        md: "1rem", // iPad Pro, Surface Pro
                                        lg: "0.875rem", // Desktop
                                    },
                                    padding: {
                                        xs: "8px 14px",
                                        sm: "10px 16px", // iPad Air
                                        md: "12px 18px", // iPad Pro, Surface Pro
                                        lg: "8px 14px", // Desktop
                                    },
                                },
                            }}
                        />
                    </Box>

                    {botContactConversation && (
                        <List sx={{ pb: 0 }}>
                        <ListItem
                            disablePadding
                            sx={{
                            borderBottom: "1px solid rgba(234, 234, 234, 0.25)",
                            borderRadius: 0,
                            }}
                        >
                            <ListItemButton
                            selected={
                                activeConversation?.contactId ===
                                botContactConversation.contactId
                            }
                            onClick={() =>
                                selectConversation(botContactConversation.contactId)
                            }
                            sx={{
                                px: { xs: 2, sm: 2 },
                                alignItems: "flex-start",
                            }}
                            >
                            {/* Avatar / Robot Icon */}
                            <ListItemIcon sx={{ minWidth: 48 }}>
                                {botContactConversation.contactImage ? (
                                <Avatar
                                    src={botContactConversation.contactImage}
                                    alt={botContactConversation.contactName || "Alli 🤖"}
                                    sx={{ width: 40, height: 40 }}
                                />
                                ) : (
                                <Avatar
                                    sx={{
                                    width: 40,
                                    height: 40,
                                    bgcolor: "primary.main",
                                    }}
                                >
                                    <SmartToyIcon sx={{ color: "#fff" }} />
                                </Avatar>
                                )}
                            </ListItemIcon>

                            {/* Name, last message, and timestamp */}
                            <Box
                                sx={{
                                display: "flex",
                                flexDirection: "column",
                                flexGrow: 1,
                                minWidth: 0,
                                }}
                            >
                                <Box
                                sx={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                }}
                                >
                                <Typography
                                    variant="body1"
                                    fontWeight={600}
                                    noWrap
                                    sx={{ fontSize: { xs: "0.95rem", sm: "1rem" } }}
                                >
                                    {botContactConversation?.contactName || "Alli Bot"}
                                </Typography>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ flexShrink: 0 }}
                                >
                                    {formatMessageTime(
                                    botContactConversation?.lastMessage?.createdAt
                                    ) || "Just now"}
                                </Typography>
                                </Box>

                                <Box
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                }}
                                >
                                <Typography
                                    variant="body2"
                                    color="text.secondary"
                                    noWrap
                                    sx={{ flexGrow: 1, maxWidth: "85%" }}
                                >
                                    {botContactConversation?.lastMessage?.message ||
                                    "How can I help you today?"}
                                </Typography>

                                {unreadCounts[botContactConversation?.contactId] > 0 && (
                                    <Badge
                                    badgeContent={
                                        unreadCounts[botContactConversation?.contactId]
                                    }
                                    color="primary"
                                    sx={{ ml: 1 }}
                                    />
                                )}
                                </Box>
                            </Box>
                            </ListItemButton>
                        </ListItem>
                        </List>
                    )}
                    <Box
                        id="conversation-list-scrollable-div-inner"
                        sx={{ flexGrow: 1, overflow: "hidden", overflowY: "auto" }}
                    >
                        {" "}
                        {/* Inner container with vertical scrolling */}
                        <InfiniteScroll
                        dataLength={conversations.length}
                        next={fetchMoreConversations}
                        hasMore={hasMoreConversations}
                        loader={
                            <Box
                            sx={{
                                display: "flex",
                                justifyContent: "center",
                                p: 2,
                            }}
                            >
                            <CircularProgress size={24} />
                            </Box>
                        }
                        endMessage={
                            <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ textAlign: "center", py: 2 }}
                            >
                            {totalConversations > 0
                                ? searchQuery
                                ? `No more results for "${searchQuery}"`
                                : "You have seen all conversations"
                                : searchQuery
                                ? `No conversations found for "${searchQuery}"`
                                : "No conversations found."}
                            </Typography>
                        }
                        scrollableTarget="conversation-list-scrollable-div-inner" // Target the inner scrollable div
                        >
                        <List sx={{ flexGrow: 1 }}>
                            {isInitialLoading
                            ? Array.from({ length: 3 }).map((_, index) => (
                                <ListItem key={`skeleton-${index}`} disablePadding>
                                    <ListItemButton>
                                    <Skeleton variant="text" width="100%" height={40} />
                                    </ListItemButton>
                                </ListItem>
                                ))
                            : conversations.map((conversation) => {
                                const name =
                                    conversation?.contactName || "Unnamed Contact";
                                return (
                                    <ListItem key={conversation.contactId} disablePadding>
                                    <ListItemButton
                                        selected={
                                        activeConversation?.contactId ===
                                        conversation.contactId
                                        }
                                        onClick={() =>
                                        selectConversation(conversation.contactId)
                                        }
                                        sx={{
                                        minHeight: { xs: 60, sm: 64 },
                                        px: { xs: 2, sm: 2 },
                                        alignItems: "flex-start",
                                        }}
                                    >
                                        {/* Avatar */}
                                        <ListItemIcon sx={{ minWidth: 48 }}>
                                        <Avatar
                                            src={conversation.contactImage}
                                            alt={conversation.contactName}
                                            sx={{ width: 40, height: 40 }}
                                        />
                                        </ListItemIcon>

                                        {/* Name, last message, and timestamp */}
                                        <Box
                                        sx={{
                                            display: "flex",
                                            flexDirection: "column",
                                            flexGrow: 1,
                                            minWidth: 0,
                                        }}
                                        >
                                        <Box
                                            sx={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            }}
                                        >
                                            <Typography
                                            variant="body1"
                                            fontWeight={600}
                                            noWrap
                                            sx={{
                                                fontSize: { xs: "0.9rem", sm: "1rem" },
                                            }}
                                            >
                                            {name}
                                            </Typography>
                                            <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            sx={{ ml: 1, flexShrink: 0 }}
                                            >
                                            {formatMessageTime(
                                                conversation?.lastMessage?.createdAt
                                            )}
                                            </Typography>
                                        </Box>

                                        <Box
                                            sx={{
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            }}
                                        >
                                            <Typography
                                            variant="body2"
                                            color="text.secondary"
                                            noWrap
                                            sx={{ flexGrow: 1, maxWidth: "85%" }}
                                            >
                                            {conversation?.lastMessage?.message ||
                                                "No messages yet"}
                                            </Typography>

                                            {unreadCounts[conversation?.contactId] > 0 && (
                                            <Badge
                                                badgeContent={
                                                unreadCounts[conversation?.contactId]
                                                }
                                                color="primary"
                                                sx={{ ml: 1 }}
                                            />
                                            )}
                                        </Box>
                                        </Box>
                                    </ListItemButton>
                                    </ListItem>
                                );
                                })}
                        </List>

                        {/* <List sx={{ flexGrow: 1 }}>
                                            {isInitialLoading
                                                ? Array.from({ length: 3 }).map(
                                                    (_, index) => (
                                                        <ListItem
                                                            key={`skeleton-${index}`}
                                                            disablePadding
                                                        >
                                                            <ListItemButton>
                                                                <Skeleton
                                                                    variant="text"
                                                                    width="100%"
                                                                    height={40}
                                                                />
                                                            </ListItemButton>
                                                        </ListItem>
                                                    )
                                                )
                                                : conversations.map((conversation) => (
                                                    <ListItem
                                                        key={conversation.contactId}
                                                        disablePadding
                                                    >
                                                        <ListItemButton
                                                            selected={
                                                                activeConversation?.contactId ===
                                                                conversation.contactId
                                                            }
                                                            onClick={() =>
                                                                selectConversation(
                                                                    conversation.contactId
                                                                )
                                                            }
                                                            sx={{
                                                                minHeight: {
                                                                    xs: 48,
                                                                    sm: 52, // iPad Air
                                                                    md: 56, // iPad Pro, Surface Pro
                                                                    lg: 48, // Desktop
                                                                },
                                                                px: {
                                                                    xs: 2,
                                                                    sm: 2.5,
                                                                    md: 3,
                                                                    lg: 2,
                                                                },
                                                            }}
                                                        >
                                                            <ListItemText
                                                                primary={
                                                                    conversation.contactName ||
                                                                    "Unnamed Contact"
                                                                }
                                                                primaryTypographyProps={{
                                                                    fontSize: {
                                                                        xs: "0.875rem",
                                                                        sm: "0.95rem", // iPad Air
                                                                        md: "1rem", // iPad Pro, Surface Pro
                                                                        lg: "0.875rem", // Desktop
                                                                    },
                                                                    fontWeight: 500,
                                                                }}
                                                            />
                                                            <Badge
                                                                badgeContent={
                                                                    unreadCounts[
                                                                        conversation
                                                                            .contactId
                                                                    ] || 0
                                                                }
                                                                color="primary"
                                                                sx={{ ml: 1 }}
                                                            />
                                                        </ListItemButton>
                                                    </ListItem>
                                                ))}
                                        </List> */}
                        </InfiniteScroll>
                    </Box>
                </Box>

                {/* Chat Area - Using Socket.IO AIChat Component */}
                <Box
                    sx={{
                        flexGrow: 1,
                        bgcolor: "background.paper",
                        display: {
                            xs: isConversationListVisible ? "none" : "flex",
                            sm: isConversationListVisible ? "none" : "flex",
                            md: isConversationListVisible ? "none" : "flex",
                            lg: "flex",
                        },
                        flexDirection: "column",
                        height: "100%", // Ensure chat area takes full height of its parent
                    }}
                >
                    {activeConversation ? (
                        <>
                            {/* Header */}
                            <Box
                                sx={{
                                    p: { xs: 2, sm: 2.5, md: 3, lg: 2 },
                                    bgcolor: "background.paper",
                                    borderBottom: 1,
                                    borderColor: "divider",
                                    display: "flex",
                                    alignItems: "center",
                                    minHeight: {
                                        xs: 64,
                                        sm: 68, // iPad Air
                                        md: 72, // iPad Pro, Surface Pro
                                        lg: 64, // Desktop
                                    },
                                }}
                            >
                                <IconButton
                                    color="inherit"
                                    aria-label="open drawer"
                                    edge="start"
                                    onClick={showConversationList}
                                    sx={{ mr: 1, display: { lg: "none" } }}
                                >
                                    <ArrowBackIcon />
                                </IconButton>
                                <ButtonBase
                                    onClick={() => {
                                        const botContactId =
                                            user?.botContactId ||
                                            user?.data?.user?.botContactId;
                                        if (
                                            activeConversation?.contactId !==
                                                botContactId &&
                                            activeConversation?.contactId
                                        ) {
                                            navigate(
                                                `/contacts/${activeConversation.contactId}`
                                            );
                                        }
                                    }}
                                    sx={{
                                        textAlign: "left",
                                        justifyContent: "flex-start",
                                        p: 0,
                                        cursor: "pointer", // Default cursor
                                        "&:hover": {
                                            bgcolor: "action.hover", // Default hover background
                                        },
                                        borderRadius: 1,
                                    }}
                                >
                                    <Typography
                                        variant="h6"
                                        sx={(theme) => {
                                            const botContactId =
                                                user?.botContactId ||
                                                user?.data?.user?.botContactId;
                                            const isBotContact =
                                                activeConversation?.contactId ===
                                                botContactId;
                                            return {
                                                fontWeight: "bold",
                                                color: isBotContact
                                                    ? "black"
                                                    : "primary.main",
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 1,
                                            };
                                        }}
                                    >
                                        {activeConversation.contactName ||
                                            "AI Conversation"}
                                        {activeConversation?.contactId ===
                                            (user?.botContactId ||
                                                user?.data?.user
                                                    ?.botContactId) && "🤖 "}
                                    </Typography>
                                </ButtonBase>
                            </Box>

                            {/* Socket.IO Chat Component */}
                            <Box
                                sx={{
                                    flexGrow: 1,
                                    // p: { xs: 2, sm: 2.5, md: 3, lg: 2 },
                                    overflowY: "auto",
                                }}
                            >
                                {" "}
                                {/* Added overflowY to chat messages */}
                                <AIChat
                                    contactId={activeConversation.contactId}
                                    contactName={activeConversation.contactName}
                                    estimateId={activeConversation.estimateId}
                                    initialConversationId={conversationId} // Pass the initial temporary ID
                                    onConversationSaved={
                                        handleConversationSaved
                                    } // Pass the callback
                                />
                            </Box>
                        </>
                    ) : (
                        <Box
                            sx={{
                                display: "flex",
                                flexDirection: "column",
                                gap: "16px",
                                alignItems: "center",
                                justifyContent: "center",
                                height: "100%",
                            }}
                        >
                            {conversationsLoading ? (
                                <Box
                                    sx={{
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "center",
                                        gap: 2,
                                    }}
                                >
                                    <CircularProgress />
                                    <Typography
                                        variant="body1"
                                        color="text.secondary"
                                    >
                                        Loading conversations...
                                    </Typography>
                                </Box>
                            ) : (
                                <>
                                    <Typography
                                        variant="body1"
                                        color="text.secondary"
                                    >
                                        Select a conversation to start chatting
                                    </Typography>
                                    <Button
                                        variant="outlined"
                                        onClick={showConversationList}
                                        sx={{
                                            display: { lg: "none" },
                                        }}
                                    >
                                        See Conversations
                                    </Button>
                                </>
                            )}
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    );
};

export default AIAssistantPage;
