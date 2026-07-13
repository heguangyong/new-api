package authz

const ResourceK12Automation = "k12_automation"

var (
	K12Read           = Permission{Resource: ResourceK12Automation, Action: ActionRead}
	K12Operate        = Permission{Resource: ResourceK12Automation, Action: ActionOperate}
	K12Write          = Permission{Resource: ResourceK12Automation, Action: ActionWrite}
	K12SensitiveWrite = Permission{Resource: ResourceK12Automation, Action: ActionSensitiveWrite}
)

func init() {
	RegisterResource(ResourceDefinition{
		Resource: ResourceK12Automation,
		LabelKey: "K12 Automation",
		Actions: []ActionDefinition{
			{
				Action:         ActionRead,
				LabelKey:       "Read K12 automation",
				DescriptionKey: "View worker health, resource pools, tasks, and redacted configuration.",
				DefaultRoles:   []string{BuiltInRoleAdmin},
			},
			{
				Action:         ActionOperate,
				LabelKey:       "Operate K12 automation",
				DescriptionKey: "Create, cancel, retry, test, and repair automation tasks.",
				DefaultRoles:   []string{BuiltInRoleAdmin},
			},
			{
				Action:         ActionWrite,
				LabelKey:       "Manage K12 resources",
				DescriptionKey: "Import and remove mailbox resources and edit non-secret settings.",
				DefaultRoles:   []string{BuiltInRoleAdmin},
			},
			{
				Action:         ActionSensitiveWrite,
				LabelKey:       "Manage K12 secrets and backups",
				DescriptionKey: "Edit secrets or import and export complete K12 worker data.",
			},
		},
	})
}
