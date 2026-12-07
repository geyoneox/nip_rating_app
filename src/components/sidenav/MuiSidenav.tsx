import React, { useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import List from "@mui/material/List";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import MenuIcon from "@mui/icons-material/MenuRounded";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeftRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";

import {
  useMenu,
  useLogout,
  useIsExistAuthentication,
  useTranslate,
  useWarnAboutChange,
  type TreeMenuItem,
} from "@refinedev/core";

import { MenuItem } from "./MenuItem";
import { MobileBottomNav } from "./MobileBottomNav";
import { useNipAccess } from "../../lib/useNipAccess";
import { taruviTokens } from "../../theme/themeOptions";
import "./sidenav.css";

const DRAWER_WIDTH_EXPANDED = 240;
const DRAWER_WIDTH_COLLAPSED = 72;
interface MuiSidenavProps {
  meta?: Record<string, unknown>;
}

export const MuiSidenav: React.FC<MuiSidenavProps> = ({ meta }) => {
  const [expanded, setExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const t = useTranslate();

  const { menuItems: allMenuItems, selectedKey } = useMenu({ meta });
  const { isAdmin, isReviewer } = useNipAccess();
  // Hide menu entries the role cannot use. The access policies are the real guard.
  const menuItems = allMenuItems.filter((item) => {
    const required = (item.meta as { requiresRole?: string } | undefined)?.requiresRole;
    if (required === "nip_admin") return isAdmin;
    if (required === "nip_reviewer") return isAdmin || isReviewer;
    return true;
  });
  const isAuthenticated = useIsExistAuthentication();
  const { mutate: mutateLogout } = useLogout();
  const { warnWhen, setWarnWhen } = useWarnAboutChange();

  const handleToggle = () => {
    if (expanded) setSearchQuery("");
    setExpanded(!expanded);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesQuery = (text?: string) =>
    !normalizedQuery || (text ?? "").toLowerCase().includes(normalizedQuery);

  const itemMatchesQuery = (item: TreeMenuItem): boolean => {
    if (matchesQuery(item.label || item.name)) return true;
    return Boolean(item.children?.some(itemMatchesQuery));
  };

  const filteredMenuItems = normalizedQuery
    ? menuItems.filter(itemMatchesQuery)
    : menuItems;

  const handleNavigate = useCallback(
    (route: string) => {
      navigate(route);
    },
    [navigate]
  );

  const handleLogout = useCallback(() => {
    if (warnWhen) {
      const confirm = window.confirm(
        t(
          "warnWhenUnsavedChanges",
          "Are you sure you want to leave? You have unsaved changes."
        )
      );
      if (confirm) {
        setWarnWhen(false);
        mutateLogout();
      }
    } else {
      mutateLogout();
    }
  }, [warnWhen, setWarnWhen, mutateLogout, t]);

  const drawerWidth = expanded ? DRAWER_WIDTH_EXPANDED : DRAWER_WIDTH_COLLAPSED;

  return (
    <>
      {/* Desktop Sidenav */}
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", md: "block" },
          "& .MuiDrawer-paper": {
            position: "fixed",
            top: "var(--nav-height, 60px)",
            left: 0,
            height: "calc(100vh - var(--nav-height, 60px))",
            width: drawerWidth,
            boxSizing: "border-box",
            borderRight: 0,
            backgroundImage: "none",
            backgroundColor: taruviTokens.surface.paper,
            color: taruviTokens.text.secondary,
            boxShadow: taruviTokens.shadow.sidebar,
            transition: "width 0.2s ease-in-out",
            overflowX: "hidden",
            zIndex: 1200,
          },
          // White rail: grey icons and labels; the active item gets a light tint, blue text and a left bar.
          "& .MuiDivider-root": { borderColor: taruviTokens.surface.borderLight },
          "& .MuiIconButton-root": { color: taruviTokens.text.secondary },
          "& .MuiListItemButton-root": {
            color: taruviTokens.text.secondary,
            borderRadius: 0,
            "&:hover": { backgroundColor: taruviTokens.neutral[100] },
            "& .MuiListItemIcon-root": { color: "inherit" },
            "& .MuiSvgIcon-root": { fontSize: 24 },
            "&.Mui-selected": {
              backgroundColor: taruviTokens.primary[50],
              backgroundImage: "none",
              color: taruviTokens.button.primaryFill,
              boxShadow: `inset 3px 0 0 ${taruviTokens.button.primaryFill}`,
              "&:hover": { backgroundColor: taruviTokens.primary[100] },
            },
          },
          "& .MuiListItemText-primary": { fontFamily: taruviTokens.font.body },
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
          }}
        >
          {/* Toggle + Search */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              p: 1,
              justifyContent: expanded ? "flex-start" : "center",
            }}
          >
            {expanded && (
              <TextField
                size="small"
                placeholder={t("search.placeholder", "Search")}
                inputProps={{ "aria-label": "Search the menu" }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                }}
                sx={{
                  flex: 1,
                  "& .MuiOutlinedInput-root": { fontSize: 13 },
                }}
              />
            )}
            <IconButton onClick={handleToggle} aria-label={expanded ? "Collapse menu" : "Expand menu"} aria-expanded={expanded}>
              {expanded ? <ChevronLeftIcon /> : <MenuIcon />}
            </IconButton>
          </Box>

          <Divider />

          {/* Menu Items */}
          <List sx={{ flexGrow: 1, overflowY: "auto", overflowX: "hidden", py: 1 }}>
            {/* Resource Menu Items */}
            {filteredMenuItems.map((item, index) => (
              <MenuItem
                key={`${item.key || item.route || item.name || "menu-item"}-${index}`}
                item={item}
                selectedKey={selectedKey || location.pathname}
                expanded={expanded}
                onNavigate={handleNavigate}
              />
            ))}

            {expanded && normalizedQuery && filteredMenuItems.length === 0 && (
              <Box sx={{ px: 2, py: 2, textAlign: "center" }}>
                <Typography variant="caption" color="text.secondary">
                  {t("search.empty", "No matches")}
                </Typography>
              </Box>
            )}
          </List>

        </Box>
      </Drawer>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        menuItems={menuItems}
        selectedKey={selectedKey || location.pathname}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />
    </>
  );
};
