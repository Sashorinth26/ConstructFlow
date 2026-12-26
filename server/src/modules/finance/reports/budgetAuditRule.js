// Which audit entries of finance hold amounts, and who may see them (D113). Owner: M4.
// A later record with prices gets a rule of its own here or in its module.
export const budgetAuditRule = (budgetRecords) => ({
  recordType: 'budget',
  permission: 'finance.budget.read',
  keep: ['status', 'projectId'],
  kinds: ['project'],
  // Older entries have no projectId of their own: then the submitted copy or the budget
  // tells it. A deleted draft of that time cannot be told.
  async places(entry) {
    const projectId =
      entry.projectId ?? entry.submittedContent?.projectId ?? (await budgetRecords.projectOf(entry.recordId));
    return projectId ? { project: String(projectId) } : null;
  },
});
