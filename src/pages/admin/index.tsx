import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import InsightsRoundedIcon from "@mui/icons-material/InsightsRounded";
import StorageRoundedIcon from "@mui/icons-material/StorageRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import { PageHero } from "../../components";
import { RefDataEditor } from "./RefDataEditor";
import { TemplatesPanel } from "./TemplatesPanel";
import { UsageReports } from "./UsageReports";
import { UsersPanel } from "./UsersPanel";
import { useNipAccess } from "../../lib/useNipAccess";

/** Shown while the role check runs, so the page is never blank. */
const Checking = () => (
  <Box sx={{ p: { xs: 2, md: 3 } }}>
    <LinearProgress aria-label="Checking access" />
  </Box>
);

/** Admin area. The policies are the real guard; this page only hides itself from other roles. */
export const AdminPage = () => {
  const { isAdmin, isSuperAdmin, isLoading } = useNipAccess();
  const [tab, setTab] = useState(0);
  if (isLoading) return <Checking />;
  if (!isAdmin) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <Alert severity="warning">The admin area is only available to administrators.</Alert>
      </Box>
    );
  }
  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <PageHero
          icon={<AdminPanelSettingsRoundedIcon />}
          title="Admin"
          subtitle="Manage reference data, worksheet templates, usage reports and people's roles."
        />
        <Paper sx={{ p: { xs: 2, md: 2.5 }, border: 1, borderColor: "divider" }}>
          <Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2.5 }}>
            <Tab icon={<StorageRoundedIcon />} iconPosition="start" label="Reference data" />
            <Tab icon={<UploadFileRoundedIcon />} iconPosition="start" label="Templates" />
            <Tab icon={<InsightsRoundedIcon />} iconPosition="start" label="Usage reports" />
            {isSuperAdmin ? <Tab icon={<GroupsRoundedIcon />} iconPosition="start" label="People and roles" /> : null}
          </Tabs>
          {tab === 0 ? <RefDataEditor /> : null}
          {tab === 1 ? <TemplatesPanel /> : null}
          {tab === 2 ? <UsageReports /> : null}
          {tab === 3 ? <UsersPanel /> : null}
        </Paper>
      </Stack>
    </Box>
  );
};

/** Usage reports page for reviewers (read-only) and admins. */
export const ReportsPage = () => {
  const { isAdmin, isReviewer, isLoading } = useNipAccess();
  if (isLoading) return <Checking />;
  if (!isAdmin && !isReviewer) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <Alert severity="warning">Usage reports are available to reviewers and administrators.</Alert>
      </Box>
    );
  }
  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <PageHero icon={<InsightsRoundedIcon />} title="Usage reports" subtitle="Read-only counts across all runs." />
        <UsageReports />
      </Stack>
    </Box>
  );
};
