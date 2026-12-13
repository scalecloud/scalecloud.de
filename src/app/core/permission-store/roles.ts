export enum Role {
    Owner = 'Owner',
    Administrator = 'Administrator',
    Billing = 'Billing'
}

export const RoleDescriptions: Record<Role, string> = {
    [Role.Owner]: 'Can\'t be removed from administrators.',
    [Role.Administrator]: 'Can add and remove users, change roles and cancel or resume the subscription.',
    [Role.Billing]: 'Can see invoices and change payment methods.'
};