-- TEAMS
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can create teams" ON teams
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Team members can view their team" ON teams
  FOR SELECT USING (is_team_member(id));

CREATE POLICY "Team members can update their team" ON teams
  FOR UPDATE USING (is_team_member(id));

-- TEAM_MEMBERS
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can join teams" ON team_members
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Team members can view members" ON team_members
  FOR SELECT USING (is_team_member(team_id));

CREATE POLICY "Users can leave team" ON team_members
  FOR DELETE USING (auth.uid() = user_id);

-- PROJECTS
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members can view projects" ON projects
  FOR SELECT USING (is_team_member(team_id));

CREATE POLICY "Team members can create projects" ON projects
  FOR INSERT WITH CHECK (is_team_member(team_id));

CREATE POLICY "Team members can update projects" ON projects
  FOR UPDATE USING (is_team_member(team_id));

-- ITEMS
ALTER TABLE items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members can view items" ON items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM projects p WHERE p.id = project_id AND is_team_member(p.team_id)
    )
  );

CREATE POLICY "Team members can insert items" ON items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p WHERE p.id = project_id AND is_team_member(p.team_id)
    )
  );

CREATE POLICY "Team members can update items" ON items
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM projects p WHERE p.id = project_id AND is_team_member(p.team_id)
    )
  );

CREATE POLICY "Team members can delete items" ON items
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM projects p WHERE p.id = project_id AND is_team_member(p.team_id)
    )
  );

-- PRICES
ALTER TABLE prices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members can view prices" ON prices
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM projects p WHERE p.id = project_id AND is_team_member(p.team_id)
    )
  );

CREATE POLICY "Team members can upsert prices" ON prices
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM projects p WHERE p.id = project_id AND is_team_member(p.team_id)
    )
  );
