# Manual acceptance test plan

Tests a person performs on the running system. Since D114 the user does them when the complete system is built.

**Rules of this document**

- A test is **Passed** only when the user performed it and confirmed the result. Nobody else marks it.
- Status is one of: Not Tested, Passed, Failed, Blocked. Blocked means it cannot be done yet; the note says why.
- Automated tests are **not** manual acceptance. Their results are in `docs/AUTOMATED_TEST_RESULTS.md`.
- Use invented data only. Never write a password or real company data here.
- One person develops for now (D69), so the responsible member is the module, not a name.

## Summary

| Component | Not Tested | Passed | Failed | Blocked | Total |
|---|---|---|---|---|---|
| M1 | 39 | 0 | 0 | 3 | 42 |
| M2 | 31 | 0 | 0 | 1 | 32 |
| M3 | 34 | 0 | 0 | 2 | 36 |
| M4 | 17 | 0 | 0 | 2 | 19 |
| Shared | 9 | 0 | 0 | 0 | 9 |
| All | 130 | 0 | 0 | 8 | 138 |

## Test users and sample data

- Make one user for each role with an `example.test` email, two warehouse managers and two finance managers. Choose your own temporary passwords.
- Projects: Lotus Residence and Garden Court. Warehouse: North Yard Store. Supplier: Example Builders Supply.
- Materials: Portland cement 50 kg (BAG, 0 decimals), River sand (M3, 3 decimals).
- Phone screen: browser developer tools, width 360 pixels.

## Shared: login and passwords

### MT-LOG-01: Log in and log out

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: design/03 section 5; D74
- Role: Any role
- Preconditions and data: An active user exists.
- Steps:
  1. Open the website address
  2. Type the email and the password
  3. Press Log in
  4. Press Log out
- Expected: After step 3 the Overview opens with your name and role. After step 4 the login page shows again.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-LOG-02: Wrong password and unknown email

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D74, D80
- Role: Any role
- Preconditions and data: An active user exists.
- Steps:
  1. Type a correct email with a wrong password and press Log in
  2. Type an email that does not exist and press Log in
- Expected: Both show the same message. No error reference is shown. You stay on the login page.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-LOG-03: Lock after wrong passwords

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D74
- Role: Any role
- Preconditions and data: A test user you may lock.
- Steps:
  1. Type a wrong password 5 times
  2. Type the correct password
- Expected: The correct password is refused for 15 minutes. After 15 minutes it works.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-LOG-04: First login forces a new password

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: design/03 section 5; F007
- Role: Any new user
- Preconditions and data: The administrator has just created the user.
- Steps:
  1. Log in with the temporary password
  2. Try to open another page by its address
  3. Choose a new password and type it twice
- Expected: Only the new password page can be used until the password is changed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-LOG-05: Weak or wrong new passwords are refused

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D74, D75
- Role: Any role
- Preconditions and data: Logged in, on the change password page.
- Steps:
  1. Try a password of 11 characters
  2. Try a common password such as repeated numbers
  3. Try a password that holds your own name
  4. Type two different new passwords
- Expected: Each is refused with a message next to the field. The old password still works.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-LOG-06: Session ends without activity

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D74
- Role: Any role
- Preconditions and data: Logged in.
- Steps:
  1. Leave the browser for more than 30 minutes
  2. Press a menu item
- Expected: The login page shows. Nothing was lost on the server.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-LOG-07: Log out another device

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D74; design/06
- Role: Any role
- Preconditions and data: The same user is logged in on two browsers.
- Steps:
  1. In browser 1 open My profile
  2. Log out the other login
  3. In browser 2 open any page
- Expected: Browser 2 is sent to the login page. Browser 1 stays logged in.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Shared: users and roles (M1)

### MT-USR-01: Create a user

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D33, D60
- Role: Administrator
- Preconditions and data: A warehouse exists.
- Steps:
  1. Open Users and add a user
  2. Enter name, an example.test email, the role Warehouse manager and the warehouse
  3. Save
- Expected: The user appears in the list. A temporary password is shown once.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-USR-02: Invalid user input

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/06
- Role: Administrator
- Preconditions and data: One user exists.
- Steps:
  1. Save with an empty name
  2. Save with no role
  3. Save with an email another user has
  4. Save with a wrong email
- Expected: Each is refused with a message. No second user is created.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-USR-03: Administrator has no other role

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D60
- Role: Administrator
- Preconditions and data: None.
- Steps:
  1. Create or edit a user with Administrator and one more role
- Expected: Refused: the administrator role cannot be combined.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-USR-04: Nobody changes their own account

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D60
- Role: Administrator
- Preconditions and data: Logged in as an administrator.
- Steps:
  1. Open your own user
  2. Try to change your roles, places or active state
- Expected: Refused: another person must do this.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-USR-05: Edit, deactivate and activate

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D60, D88, D94
- Role: Administrator
- Preconditions and data: A second user who is logged in on another browser.
- Steps:
  1. Change the roles of that user
  2. Check the other browser
  3. Deactivate the user with a reason
  4. Try to log in as that user
  5. Activate the user again
- Expected: The change logs the user out. An inactive user cannot log in. After activating, login works.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-USR-06: Two administrators edit the same user

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/05 section 1
- Role: Administrator
- Preconditions and data: Two browsers on the same user.
- Steps:
  1. Save a change in browser 1
  2. Save a change in browser 2
- Expected: Browser 2 is told somebody changed it and shows the new data.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-USR-07: Reset a forgotten password

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/03 section 5
- Role: Administrator
- Preconditions and data: Another user is logged in.
- Steps:
  1. Press the button to make a new temporary password and confirm
  2. Check the other browser
  3. Log in with the old and then the new password
- Expected: The user is logged out. Only the new password works, and it must be changed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-USR-08: Users page only for the administrator

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/03
- Role: Warehouse manager
- Preconditions and data: Logged in.
- Steps:
  1. Look at the menu
  2. Type the address /users
- Expected: No Users item. The address shows Not allowed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Shared: audit log (M1)

### MT-AUD-01: Read the audit log

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/03; D35
- Role: Administrator and Owner / auditor
- Preconditions and data: Some records were changed.
- Steps:
  1. Open the audit log page
- Expected: Time, person, action and record of each change are listed.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: There is no audit log page yet. Only the server address exists.

### MT-AUD-02: Budget amounts hidden from the administrator

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D113
- Role: Administrator, then Owner / auditor
- Preconditions and data: A submitted budget exists.
- Steps:
  1. Open the audit log page as each role and find the budget
- Expected: The administrator sees no amount and a mark that amounts are hidden. The auditor sees them.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: There is no audit log page yet.

### MT-AUD-03: History on a record

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D87
- Role: Warehouse manager
- Preconditions and data: A material you created and edited.
- Steps:
  1. Open the material
  2. Read its history
- Expected: Who did what and when is listed, newest first.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Shared: menu and pages (M3)

### MT-NAV-01: Menu shows only allowed pages

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/03, design/06
- Role: Each of the 10 roles
- Preconditions and data: One user for each role.
- Steps:
  1. Log in as each role
  2. Write down the menu items
- Expected: Each role sees only the pages its permissions allow. Budgets: procurement manager, project manager, both finance roles, auditor. Stock value: project manager, both finance roles, auditor. Users: administrator.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-NAV-02: A typed address is still refused

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Site engineer
- Preconditions and data: Logged in.
- Steps:
  1. Type /budgets, /stock-value, /suppliers and /users
- Expected: Each shows Not allowed and no data.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-NAV-03: Page that does not exist

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Any role
- Preconditions and data: Logged in.
- Steps:
  1. Type an address such as /nothing
- Expected: A not found page shows, with a way back.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-NAV-04: Lists: search, filter, pages, empty

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Warehouse manager
- Preconditions and data: More than 25 materials.
- Steps:
  1. Search for part of a name
  2. Filter by category and status
  3. Go to page 2
  4. Search for something that does not exist
- Expected: The list changes each time. An empty result says what to do.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-NAV-05: Leaving with unsaved changes

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Warehouse manager
- Preconditions and data: A material form is open.
- Steps:
  1. Type in a field
  2. Press another menu item
  3. Choose to stay
  4. Press it again and choose to leave
- Expected: You are asked first. Nothing is saved when you leave.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-NAV-06: Phone screen

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Any role
- Preconditions and data: Browser developer tools, width 360.
- Steps:
  1. Open each menu page
  2. Open one record and one form on each
- Expected: Everything can be read and pressed. The page does not scroll sideways.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-NAV-07: No connection

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Any role
- Preconditions and data: Logged in.
- Steps:
  1. Switch the browser to offline in developer tools
  2. Press Save on a form
  3. Go online and press Save again
- Expected: A message says there is no connection. After going online the save works once.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Materials and warehouses (M2)

### MT-MAT-01: Create and edit a material

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D71, D85, D86
- Role: Warehouse manager
- Preconditions and data: None.
- Steps:
  1. Add Portland cement 50 kg, Cement and concrete, unit BAG, 0 decimals
  2. Edit the name
- Expected: It gets a code like MAT-0001 that cannot be edited.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-MAT-02: Invalid material

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D71
- Role: Warehouse manager
- Preconditions and data: One material exists.
- Steps:
  1. Save with no name
  2. Choose BAG with 2 decimals
  3. Save the same name with other capital letters
- Expected: All are refused with a message.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-MAT-03: Unit locks after use

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D14
- Role: Warehouse manager
- Preconditions and data: A material with opening stock.
- Steps:
  1. Try to change its unit or decimals
- Expected: Refused: the material is in use.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-MAT-04: Deactivate and activate a material

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D61
- Role: Warehouse manager
- Preconditions and data: One active material.
- Steps:
  1. Deactivate with a reason
  2. Try to post opening stock for it
  3. Activate it
- Expected: An inactive material is not offered for new work. Its history stays.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-MAT-05: Other roles only read materials

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: design/03
- Role: Storekeeper
- Preconditions and data: Logged in.
- Steps:
  1. Open Materials
- Expected: The list shows. There is no Add, Edit or Deactivate.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-WH-01: Create and edit a warehouse

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D53, D86, D89
- Role: Administrator
- Preconditions and data: None.
- Steps:
  1. Add North Yard Store with an invented address
  2. Edit the address
  3. Add a second warehouse with the same name
- Expected: Code like WH-0001. The same name is refused.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-WH-02: Deactivate a warehouse

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D61; FIXES F054
- Role: Administrator
- Preconditions and data: One warehouse with stock and one empty.
- Steps:
  1. Deactivate the warehouse with stock
  2. Deactivate the empty one
  3. Activate it again
- Expected: The one with stock is refused. The empty one becomes inactive.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Suppliers (M1)

### MT-SUP-01: Create and edit a supplier

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D98, D100, D102
- Role: Procurement officer
- Preconditions and data: None.
- Steps:
  1. Add Example Builders Supply, a contact name, phone 011 234 5678 and one category
  2. Open it and edit the phone
- Expected: Code like SUP-0001. Rating shows that there is none yet.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-SUP-02: Invalid supplier

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D99, D102
- Role: Procurement officer
- Preconditions and data: One supplier exists.
- Steps:
  1. Save with no category
  2. Save with a wrong phone
  3. Save with a wrong email
  4. Save the same name again
- Expected: All are refused with a message.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-SUP-03: Only the procurement manager deactivates

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/03
- Role: Procurement officer, then Procurement manager
- Preconditions and data: One active supplier.
- Steps:
  1. As officer open the supplier
  2. As manager deactivate it with a reason and activate it
- Expected: The officer has no Deactivate button. The manager can do both.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-SUP-04: Two people edit one supplier

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/05 section 1
- Role: Procurement manager
- Preconditions and data: Two browsers on the same supplier.
- Steps:
  1. Save in browser 1
  2. Save in browser 2
- Expected: Browser 2 is told it changed and shows the new data.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Opening stock, levels, movements and value (M2 with M4)

### MT-STK-01: Post opening stock

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D15, D83, D101
- Role: Warehouse manager
- Preconditions and data: An active material and warehouse assigned to you.
- Steps:
  1. Press Post opening stock
  2. Enter 80 bags at LKR 1920.00
  3. Read the question and press Cancel
  4. Press Post opening stock again and confirm
- Expected: Cancel keeps what was typed. After confirming, On hand and Available are 80. No cost is shown to this role.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-02: Invalid opening stock

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D14, D72
- Role: Warehouse manager
- Preconditions and data: A BAG material.
- Steps:
  1. Try quantity 0, -1, 1.5 and 2000000
  2. Try cost 0 and cost 1.005
- Expected: Each is refused next to the field.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-03: Only once for a material in a warehouse

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: Business rules (posts once); D101
- Role: Warehouse manager
- Preconditions and data: Opening stock was posted.
- Steps:
  1. Post it again for the same material and warehouse
  2. In two windows, confirm two postings at the same moment for a new pair
- Expected: Only one posting exists each time. The quantity is not doubled.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-04: Press Post twice quickly

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: design/05 (Key)
- Role: Warehouse manager
- Preconditions and data: A new material.
- Steps:
  1. Double click the confirm button
- Expected: One movement is created.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-05: Reverse opening stock

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D10, D52, D101
- Role: A second warehouse manager of the same warehouse
- Preconditions and data: Opening stock posted by the first manager, with no later movement.
- Steps:
  1. As the first manager open the stock
  2. As the second manager reverse it with a reason
  3. Post a correct opening stock
- Expected: The poster cannot reverse it. The second manager can. Both records stay, and the new posting works.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-06: Set reorder and target levels

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D106
- Role: Warehouse manager
- Preconditions and data: An active material.
- Steps:
  1. Set reorder 20 and target 100
  2. Try target 10 with reorder 20
  3. Set both to 0
- Expected: Wrong levels are refused. The others show in the list.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-07: Warehouse scope

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: design/03
- Role: Warehouse manager of another warehouse
- Preconditions and data: Two warehouses with stock.
- Steps:
  1. Open Stock and Stock movements
- Expected: Only your own warehouse shows.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-STK-08: Stock movements list

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: design/06
- Role: Storekeeper
- Preconditions and data: Opening stock and a reversal exist.
- Steps:
  1. Open Stock movements
  2. Filter by warehouse and material
- Expected: Each movement shows type, in or out and the quantity afterwards. Nothing can be edited.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-VAL-01: Stock value report

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D15, D105; design/08
- Role: Finance manager
- Preconditions and data: 80 bags at LKR 1920.00 and 10 bags of another material at LKR 100.00.
- Steps:
  1. Open Stock value
- Expected: Values are LKR 153,600.00 and LKR 1,000.00, with headings Material, Warehouse, Quantity, Average cost, Value.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-VAL-02: Cost hidden without permission

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D103, D104
- Role: Warehouse manager
- Preconditions and data: Stock with a cost exists.
- Steps:
  1. Open Stock and a stock item
  2. Type /stock-value
- Expected: No cost or value anywhere. The report address shows Not allowed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Projects, sites and phases (M3)

### MT-PRJ-01: Create a project with its first site

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D53, D90, D96
- Role: Administrator
- Preconditions and data: None.
- Steps:
  1. Add Lotus Residence, a client, a location, a start date and one site name and address
- Expected: Codes like PRJ-0001 and SITE-01. Status Planned.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: An earlier version of this screen was reviewed by the user, without a result for each step.

### MT-PRJ-02: Invalid project

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D91, D96
- Role: Administrator
- Preconditions and data: One project exists.
- Steps:
  1. Leave required fields empty
  2. End date before start date
  3. Use an existing project name
- Expected: All are refused with a message.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PRJ-03: Project status changes

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D62
- Role: Project manager of the project
- Preconditions and data: A planned project.
- Steps:
  1. Set to active with a reason
  2. Put on hold
  3. Set to active
  4. Try to change without a reason
- Expected: Only the listed changes are offered. A reason is required.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PRJ-04: Add and edit sites and phases

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D93
- Role: Project manager
- Preconditions and data: An active project.
- Steps:
  1. Add a second site
  2. Add a phase with progress 40
  3. Try progress 101
  4. Try two phases with one name
- Expected: Valid entries save. The wrong ones are refused.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PRJ-05: Project scope

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/03; D92
- Role: Project manager and Site engineer
- Preconditions and data: Two projects; each person assigned to one.
- Steps:
  1. Open Projects as each
  2. Type the address of the other project
- Expected: Only the own project shows. The other says not found.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PRJ-06: Close a site

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D58, D97; FIXES F058 to F062
- Role: Project manager
- Preconditions and data: An active site.
- Steps:
  1. Press Close site
  2. Read the question
  3. Give a reason
- Expected: The question says what is not checked yet. The site is Closed and read-only.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PRJ-07: Open a closed site for correction

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D59, D95
- Role: Project manager
- Preconditions and data: A closed site.
- Steps:
  1. Press Open for correction with a reason
  2. Try to edit the site
  3. Close it again
- Expected: Status Under correction. It stays read-only and can be closed again.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PRJ-08: Complete a project

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D58, D95
- Role: Project manager
- Preconditions and data: An active project with one open site.
- Steps:
  1. Complete the project
  2. Close all sites and complete it
  3. Set it to active again
- Expected: Refused while a site is open. A completed project is read-only.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Project budgets (M4), including the pending tests of pull request 13

### MT-BUD-01: Create a budget

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D30, D64, D85, D109
- Role: Finance officer
- Preconditions and data: An active project Lotus Residence, a finance officer, two finance managers and its project manager.
- Steps:
  1. Open Budgets and add one
  2. Choose the project
  3. Enter Cement and concrete 600000, Steel 400000.50, Timber 0, others empty
  4. Save
- Expected: Total LKR 1,000,000.50. Timber shows 0.00. Empty categories are not listed. Status Draft. Committed, Used and Available say Not shown until it is approved.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-02: Invalid amounts

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D72, D109
- Role: Finance officer
- Preconditions and data: A draft budget.
- Steps:
  1. Enter -1, 1.005 and letters
  2. Save a budget with every box empty
  3. Press Submit on it
- Expected: Wrong amounts are refused. An empty draft saves but cannot be submitted.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-03: Submit

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/02
- Role: Finance officer
- Preconditions and data: A draft with a total above 0.
- Steps:
  1. Press Submit and confirm
  2. Look for Edit
- Expected: Status Submitted. No Edit.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-04: Return with a reason

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/02
- Role: Finance manager
- Preconditions and data: A submitted budget.
- Steps:
  1. Press Return without a reason
  2. Give a reason and return
- Expected: A reason is required. It is Draft again and shows Returned with the reason.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-05: Edit and submit again

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/02; D55
- Role: Finance officer
- Preconditions and data: A returned budget.
- Steps:
  1. Change Steel
  2. Save
  3. Submit
  4. Read the history
- Expected: Both submissions are in the history. The history names the changed fields.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-06: Approve

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/02; D108
- Role: Finance manager who did not work on it
- Preconditions and data: A submitted budget.
- Steps:
  1. Press Approve and confirm
- Expected: Status Approved. No Edit, Cancel or Delete.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-07: A second budget is refused

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D108
- Role: Finance officer
- Preconditions and data: A project that already has a budget that is not cancelled.
- Steps:
  1. Add another budget for it
  2. In two windows save a budget for another project at the same moment
- Expected: Refused each time: one budget per project.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-08: Old page of finance manager A

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D112
- Role: Finance managers A and B, finance officer
- Preconditions and data: An active project Lotus Residence, a finance officer, two finance managers and its project manager. A submitted budget, open in A's browser.
- Steps:
  1. As B, in a private window, return it
  2. As officer change an amount and submit again
  3. On A's old page press Approve
  4. Check the amounts and approve
- Expected: Step 3 shows the new amounts and says the budget changed. It stays Submitted until step 4.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-09: Preparer or editor cannot approve

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D108
- Role: A user with both Finance officer and Finance manager
- Preconditions and data: A budget this user created, and another that the user only edited.
- Steps:
  1. Submit each as the officer
  2. Open each as this user and look for Approve
- Expected: No Approve button, with the explanation. Another finance manager can approve.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-10: Project manager sees only own projects

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/03
- Role: Project manager
- Preconditions and data: Budgets for two projects; you manage one.
- Steps:
  1. Open Budgets
  2. Type the address of the other budget
- Expected: Only your project is listed. The other says not found.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-11: Cancel and delete

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D55, D108
- Role: Finance officer
- Preconditions and data: A draft never submitted and a returned draft.
- Steps:
  1. Delete the first
  2. Look for Delete on the second
  3. Cancel it with a reason
  4. Add a new budget for that project
- Expected: Only the never submitted one can be deleted. A cancelled one stays listed, and a new one can be made.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-12: Completed project

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D110
- Role: Finance officer
- Preconditions and data: A completed project.
- Steps:
  1. Add a budget
- Expected: The project is not offered.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-13: Budget pages on a phone

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/06
- Role: Finance manager
- Preconditions and data: One budget; width 360.
- Steps:
  1. Open Budgets
  2. Open the budget
- Expected: Everything is readable without sideways scrolling.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Connections between the parts that exist

### MT-INT-01: Assignments control what a user sees

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D33, D94
- Role: Administrator, then Project manager
- Preconditions and data: Two projects.
- Steps:
  1. Assign the project manager to one project
  2. Log in as that user and check Projects and Budgets
  3. Change the assignment and log in again
- Expected: Both pages follow the assignment.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-INT-02: Inactive records in other forms

- Component: Shared (responsible: the four modules together; one developer for now, D69)
- Rule: D61
- Role: Warehouse manager
- Preconditions and data: One inactive material and warehouse.
- Steps:
  1. Open the opening stock form
- Expected: Neither is offered. If none is active, the form says what to do.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Material plans and site requests (M3, with M2 and M4)

### MT-PLN-01: Prepare and approve a material plan

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/02; D116
- Role: Site engineer, then Project manager
- Preconditions and data: Lotus Residence is active with one site and a phase Foundation. Material Portland cement 50 kg exists.
- Steps:
  1. As engineer add a plan for the site: phase Foundation, cement 500 bags, waste limit 5
  2. Submit it
  3. As manager approve it
- Expected: The plan gets a number like MP-2026-0001, then shows Approved with 500 planned, 0 requested, 500 left.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PLN-02: Invalid plan input

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D19, D14
- Role: Site engineer
- Preconditions and data: Lotus Residence is active with one site and a phase Foundation. Material Portland cement 50 kg exists.
- Steps:
  1. Save a plan with no quantity
  2. With 1.5 bags
  3. With a waste limit of 101
  4. With the same material on two lines
  5. Try to add a 21st line
- Expected: Each is refused with a message at its line. There is no 21st line. Nothing is saved.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PLN-03: Return, correct and cancel a plan

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D55 S1
- Role: Site engineer and Project manager
- Preconditions and data: Lotus Residence is active with one site and a phase Foundation. Material Portland cement 50 kg exists.
- Steps:
  1. Submit a plan
  2. Return it without a reason, then with one
  3. Edit and submit again
  4. Return it and look for Delete
  5. Cancel it
- Expected: A reason is needed. A plan that was submitted has no Delete. The history shows both submissions.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PLN-04: Plans stay inside assigned sites

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/03
- Role: Site engineer and Project manager of another site
- Preconditions and data: A plan of Lotus Residence; users assigned to Garden Court only.
- Steps:
  1. Open Material plans as each
  2. Type the address of the Lotus plan
- Expected: The plan is not listed and the address says not found.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-01: Request 200 bags with 80 in stock

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D65; design/09 section 4
- Role: Site engineer, then Project manager
- Preconditions and data: An approved plan of 500 bags, an approved budget of LKR 1,000,000.00, and 80 bags of opening stock at LKR 1,900.00 in North Yard Store.
- Steps:
  1. As engineer add a request for 200 bags and submit it
  2. As manager open it
  3. Approve it
  4. Open the budget as finance manager
- Expected: The request shows 80 reserved and 120 short. The plan shows 200 requested. The budget shows Committed 380,000.00 and Available 620,000.00. On the stock page 80 are reserved.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-02: Never more than the plan has left

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D117, D120
- Role: Site engineer
- Preconditions and data: An approved plan of 500 bags.
- Steps:
  1. Make two drafts of 300 bags
  2. Submit the first
  3. Submit the second
  4. Cancel the first
  5. Submit the second
- Expected: The second is refused while the first holds 300, and works after the first is cancelled.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-03: No approval without a budget, or over it

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D64
- Role: Project manager
- Preconditions and data: A submitted request of 200 bags; first no approved budget, then a budget of LKR 379,999.99.
- Steps:
  1. Try to approve with no budget
  2. Approve a budget of 379,999.99
  3. Try to approve again
- Expected: Both are refused with the reason. Nothing is reserved.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-04: Estimated price for a material never bought

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D54
- Role: Project manager
- Preconditions and data: A submitted request for a material with no opening stock; an approved budget.
- Steps:
  1. Press Approve without a price
  2. Type an estimated price
  3. Approve
- Expected: Refused without a price. Approved with it.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-05: The preparer cannot approve

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/03
- Role: A user with Site engineer and Project manager
- Preconditions and data: An approved plan.
- Steps:
  1. Make and submit a request
  2. Look for Approve
- Expected: There is no Approve button, with a note saying why.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-06: Close a request

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D57, D58
- Role: Project manager
- Preconditions and data: An approved request with 80 reserved.
- Steps:
  1. Close it with a reason
  2. Look at the stock, the plan and the budget
- Expected: The reservation is 0, the plan has its quantity back and Committed is 0.00. The request cannot be changed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-07: Two managers approve at the same moment

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/09; D64
- Role: Two Project managers
- Preconditions and data: Two submitted requests of 80 bags each, 80 in stock.
- Steps:
  1. Open one request in each of two browsers
  2. Press Approve in both as close together as you can
- Expected: Both may be approved, but only 80 bags are reserved in total.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-08: Prices stay hidden

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D103
- Role: Site engineer, Storekeeper, Warehouse manager, Procurement officer
- Preconditions and data: An approved request.
- Steps:
  1. Open the request as each role
- Expected: No price, value or budget figure shows.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-09: A site with an unfinished request is not closed

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D58, D97
- Role: Project manager
- Preconditions and data: A site with one approved request.
- Steps:
  1. Press Close site and give a reason
  2. Close the request
  3. Close the site again
- Expected: The first is refused and names the request. The second works.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-10: Plans and requests on a phone

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/06
- Role: Site engineer
- Preconditions and data: Browser developer tools, width 360.
- Steps:
  1. Make a plan and a request with two lines each
  2. Open both
- Expected: Everything can be read and pressed. The page does not scroll sideways.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQ-11: Prices follow the role of the project

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D121
- Role: Site engineer of Lotus Residence who is also project manager of Garden Court
- Preconditions and data: Both projects have an approved budget and a submitted request for a material with a price.
- Steps:
  1. Log in as that user
  2. Open the request of Lotus Residence
  3. Open the request of Garden Court
- Expected: Lotus Residence: no expected price, expected value or budget left. Garden Court: all three are shown.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-14: Committed, used and available

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D118; D103
- Role: Finance manager, then Procurement manager
- Preconditions and data: An approved budget and one approved request.
- Steps:
  1. Open Budgets as finance manager
  2. Open them as procurement manager
- Expected: The finance manager sees the three figures. The procurement manager sees Not shown.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-BUD-15: Budget figures follow the role of the project

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: D121
- Role: Procurement manager who is also project manager of Garden Court
- Preconditions and data: Both projects have an approved budget.
- Steps:
  1. Log in as that user
  2. Open the budget list
  3. Open each of the two budgets
- Expected: Both budgets and their amounts are listed. Committed, Used and Available show for Garden Court and say Not shown for Lotus Residence, in the list and on the page.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Requisitions (M1, with M2 and M3)

### MT-REQN-01: Requisition the shortage of a site request

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D57, D122
- Role: Procurement officer
- Preconditions and data: An approved request for 200 bags with 80 reserved and 120 short.
- Steps:
  1. Open Requisitions and press Add requisition
  2. Choose the site request
  3. Check the lines and the delivery warehouse, give a date and save
  4. Submit
- Expected: The line is filled with 120. The warehouse is shown and cannot be changed. After submit the request shows 0 short. Nothing shows as ordered and no price is shown.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQN-02: Never more than is short

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D57
- Role: Procurement officer
- Preconditions and data: 120 bags short.
- Steps:
  1. Try to save 121
  2. Save two drafts of 70
  3. Submit both
- Expected: 121 is refused at the line. The second submit is refused and says 50 is still short.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQN-03: Return, submit again, cancel

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D57, D112
- Role: Procurement manager, then Procurement officer
- Preconditions and data: A submitted requisition for 120.
- Steps:
  1. Return it with a reason
  2. Look at the site request
  3. Submit again, approve, then cancel with a reason
  4. Look at the site request
- Expected: After return and after cancel the request shows 120 short again, once. The history shows each step.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQN-04: Who prepared cannot approve; who sees what

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D124, D125
- Role: Procurement manager who is also procurement officer; Project manager; Warehouse manager
- Preconditions and data: A refill and a site requisition.
- Steps:
  1. Submit and try to approve your own
  2. Open the list as project manager
  3. Open the list as a warehouse manager of another warehouse
- Expected: No Approve button for your own. The project manager sees no refill. The other warehouse sees neither. No price or budget figure anywhere.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQN-05: Closing the site request ends the claim

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D58
- Role: Project manager, then Procurement manager
- Preconditions and data: An approved requisition for an open request.
- Steps:
  1. Close the site request
  2. Open the requisition
- Expected: It says the site request is closed, holds 0 of the shortage and cannot be approved. It can still be cancelled.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-REQN-06: Refill, hold and inactive records

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D13, D61, D62
- Role: Warehouse manager
- Preconditions and data: A project on hold and a material that can be deactivated.
- Steps:
  1. Make a refill for your warehouse and submit it
  2. Try to submit a requisition of the project on hold
  3. Deactivate a material and try to submit a requisition with it
  4. Use a phone screen for the form
- Expected: The refill is accepted. The other two are refused with a clear message. The form fits the phone and shows the available stock.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Requests for quotation (M1)

### MT-RFQ-01: Ask suppliers for an approved requisition

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D127, D129, D130, D131, D132
- Role: Procurement officer
- Preconditions and data: An approved requisition with two lines; two active suppliers, one of another category.
- Steps:
  1. Open the requisition and press New request for quotation
  2. Look at the lines and the suppliers, choose one supplier, then both
  3. Try a past date, then a date from today, and save
  4. Press Mark as sent
  5. Use a phone screen for the form and the page
- Expected: Each line has its full quantity. The supplier of another category is marked but can be chosen. With one supplier a reminder appears. The past date is refused. The dialog says that no email is sent. No price and no budget figure is shown.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-RFQ-02: One open request for a line; cancel before the requisition

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D127, D128
- Role: Procurement officer, procurement manager
- Preconditions and data: A requisition with a sent RFQ for one of its lines.
- Steps:
  1. Start another RFQ for the same requisition
  2. As the manager, try to cancel the requisition
  3. As the officer, cancel the RFQ, then start a new one for the line
- Expected: The taken line cannot be chosen and the message names the RFQ. Cancelling the requisition is refused and names the open RFQ. After cancelling, the line can be chosen again.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-RFQ-03: Weights

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D25
- Role: Procurement manager, procurement officer
- Preconditions and data: A draft or sent RFQ.
- Steps:
  1. As the manager, save 60, 30, 20
  2. Save 60, 20, 20
  3. Open the same RFQ as the officer
- Expected: 50, 30, 20 at first. The first change is refused, the second saved and shown in the history. The officer sees the weights but cannot change them.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-RFQ-04: Closed site request, hold and inactive records

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D58, D61, D62, D126
- Role: Procurement officer
- Preconditions and data: A draft RFQ of a site requisition.
- Steps:
  1. Put the project on hold and try to send; set it active again
  2. Deactivate the invited supplier and try to send; activate again
  3. Close the site request and try to send
  4. Cancel the RFQ
- Expected: Each send is refused with a clear message. Cancelling works. No new RFQ can be started for the closed request.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Supplier quotations and comparison (M1)

### MT-QT-01: Enter and record a quotation

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D137, D140
- Role: Procurement officer
- Preconditions and data: A sent RFQ with two lines and three invited suppliers.
- Steps:
  1. Add a quotation with a price and discount for each line and a delivery charge
  2. Try a price of 0, a discount of 100 and 366 delivery days
  3. Record it
  4. Try to enter a second one for the same supplier; withdraw the first and enter a new one
- Expected: The total shown before and after saving is the same and correct. Wrong values are refused beside their fields. Only one quotation for a supplier at a time.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-QT-02: Comparison and scores

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D08, D25, D26, D51
- Role: Procurement officer, then procurement manager
- Preconditions and data: A sent RFQ of 120 bags. Offers 1,950 (5 days), 1,900 (7 days), 1,920 (3 days); ratings can only be "New" until evaluations exist.
- Steps:
  1. Record the three offers
  2. Read the scores, parts, total and rank
  3. As procurement manager try to change the weights
  4. Add one offer after the answer-by date
- Expected: Each score equals price + delivery + quality and the best is first. The weights are fixed after the first recording. The late offer is marked "Late", every supplier "New".
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-QT-03: Select an offer

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D138, D139
- Role: Procurement officer
- Preconditions and data: Three recorded offers.
- Steps:
  1. Select the second offer without a reason, then with one
  2. Open the RFQ and the other quotations
  3. Try a new RFQ for the same requisition line
- Expected: A reason is required. The RFQ is Closed, the others "Not selected", the saved score and rank stay visible. The line cannot be asked again.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-QT-04: Selecting is new work

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D58, D61, D62
- Role: Procurement officer
- Preconditions and data: A recorded offer of a site requisition.
- Steps:
  1. Put the project on hold and try to select
  2. Deactivate the material, then the warehouse, then the supplier, trying each time
  3. Close the site request and try to select
- Expected: Each is refused with a clear message and nothing changes.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-QT-05: Who sees quotations and prices

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D113; design/03
- Role: Finance manager, administrator, storekeeper
- Preconditions and data: A selected quotation.
- Steps:
  1. As finance manager open Quotations and one quotation
  2. As administrator open the audit log entries of quotations
  3. As storekeeper type the address /quotations
- Expected: The finance manager reads the offer and comparison without the RFQ menu and without buttons. The administrator sees no price. The storekeeper is refused.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-QT-06: Phone width

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/06
- Role: Procurement officer
- Preconditions and data: A sent RFQ with two offers.
- Steps:
  1. At phone width add a quotation and record it
  2. Read the comparison and select
- Expected: Nothing needs sideways scrolling; every value has its label; buttons can be pressed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Purchase orders (M1)

### MT-PO-01: Create, approve and issue a site order (IC3)

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D57, D148 to D150
- Role: Procurement officer, then procurement manager
- Preconditions and data: A selected quotation of 120 bags at 1,920 for a site request of 200 with 80 reserved.
- Steps:
  1. Open the quotation, press Create purchase order, choose a promised date, save
  2. Submit; approve as the manager; issue
  3. Open the requisition and the budget
- Expected: Prices are copied and cannot be typed. Requisition shows Ordered. The budget goes up only by the price difference and the delivery charge.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-02: Refill order with two materials

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D64, D19
- Role: Procurement officer and manager
- Preconditions and data: A selected quotation of a two-line refill requisition.
- Steps:
  1. Create, submit, approve and issue the order
- Expected: Both lines and the total are right. No project budget changes.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-03: Who sees prices

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D149, D121
- Role: Storekeeper, warehouse manager, project manager, finance officer
- Preconditions and data: An issued project order.
- Steps:
  1. Open the list, the order and its history as each role
  2. Open the audit log as administrator
- Expected: Storekeeper, warehouse manager and administrator see no price, total, delivery charge or typed reason. Finance and the project manager of that project see them.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-04: Expired quotation

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D148
- Role: Procurement officer
- Preconditions and data: An approved order whose quotation has expired.
- Steps:
  1. Press Issue and leave the box empty
  2. Type how the price was confirmed and issue
- Expected: Refused without a note. The note, the person and the time are shown.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-05: Over budget and no budget

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D17, D64
- Role: Procurement manager, project manager
- Preconditions and data: An approved project order and a budget that is too small.
- Steps:
  1. Press Issue
  2. Compare the message as procurement manager and as a person with cost access
- Expected: Refused, the order stays Approved. Only cost access shows the amount short.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-06: Return, cancel and close short

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D57, D58, D151
- Role: Procurement manager
- Preconditions and data: A submitted order and an issued order.
- Steps:
  1. Return one with a reason
  2. Cancel an issued order and order the quotation again
  3. Close short an issued order
  4. Try to cancel a requisition that has an order
- Expected: Reasons are kept. Ordered quantity goes back once. The message names the order.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-07: Phone width

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: design/06
- Role: Any
- Preconditions and data: Any order.
- Steps:
  1. At phone width open the list, the new order page and one order
- Expected: Nothing runs off the screen and every button can be pressed.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-08: Cancel after closing a line short

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D152
- Role: Procurement manager
- Preconditions and data: An issued order with two lines.
- Steps:
  1. Close one line short
  2. Look for Cancel order
  3. Close the other line short
- Expected: No Cancel button. Closing the second line ends the order as Closed short.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-PO-09: Release requisition lines

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D153
- Role: Procurement manager
- Preconditions and data: A requisition with one line ordered and two not.
- Steps:
  1. Open the requisition, tick one unordered line, press Release lines, give a reason
  2. Try to ask for the released line in a new RFQ
  3. Cancel the order and open the requisition
- Expected: The shortage gets the quantity back. The released line is shown with date and reason, cannot be asked for, and stays released after the cancel.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Goods receipts (M2)

### MT-GRN-01: Receive part of an order

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D18, D57
- Role: Storekeeper, then warehouse manager
- Preconditions and data: An issued order for 120 bags for a site request.
- Steps:
  1. As storekeeper press "Receive goods", enter delivered 75, accepted 70, rejected 5 with a reason, and save
  2. As warehouse manager post it
  3. Open Stock, the order and the site request
- Expected: Stock rises by 70, all reserved for the request; order Partly received, 50 outstanding; no price on any of these pages.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-GRN-02: Date and delivery note rules

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D155, D156
- Role: Storekeeper
- Preconditions and data: An issued order with one receipt.
- Steps:
  1. Enter tomorrow as the received date
  2. Enter a date before the order was issued
  3. Enter the delivery note of the first receipt with other case and extra spaces
- Expected: Each is refused with a clear message.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-GRN-03: Everything rejected

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D157
- Role: Storekeeper, warehouse manager
- Preconditions and data: An issued order.
- Steps:
  1. Receive with accepted 0 and a reason
  2. Post it
  3. Check stock and the order
- Expected: Posted and on record; stock and order unchanged.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-GRN-04: Reverse a receipt

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D10, D52
- Role: Two warehouse managers
- Preconditions and data: A posted receipt.
- Steps:
  1. As the manager who posted it, look for Reverse
  2. As another manager reverse it with a reason
  3. Check stock and the order
- Expected: The poster has no Reverse button. After reversing, stock and order are as before and the receipt stays visible.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-GRN-05: Budget after receiving

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: F070
- Role: Finance manager
- Preconditions and data: A project with an issued order.
- Steps:
  1. Note the committed amount of the budget
  2. Post a receipt
  3. Look again, then reverse the receipt
- Expected: The committed amount does not change.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Material issues (M2)

### MT-ISS-01: Send part of a request

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D160, D52
- Role: Storekeeper, then warehouse manager
- Preconditions and data: An approved request with 80 bags reserved.
- Steps:
  1. As storekeeper open the request and press "Send goods"
  2. Leave the vehicle number empty and save
  3. Enter it, send 50 and save
  4. As warehouse manager dispatch it
  5. Open Stock, Stock movements and the request
- Expected: The empty vehicle number is refused. After dispatch stock is 30 lower, the movement says "Sent to site", the request shows 50 sent and 30 reserved. No price anywhere.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-ISS-02: Only what is reserved

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: design/09
- Role: Storekeeper, warehouse manager
- Preconditions and data: A request with 30 bags still reserved; two drafts of 30.
- Steps:
  1. Enter a draft of 31
  2. Save two drafts of 30
  3. Dispatch both
- Expected: 31 is refused. The first dispatch works, the second is refused because nothing is reserved any more.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-ISS-03: Reverse and correct

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D10, D62
- Role: Two warehouse managers, project manager
- Preconditions and data: A dispatched issue.
- Steps:
  1. As the manager who dispatched it, look for Reverse
  2. As another manager reverse it with a reason
  3. Put the project on hold
  4. As storekeeper press "Enter the correct dispatch", save, and dispatch it
- Expected: The dispatcher has no Reverse button. Stock and reservation are as before. The correct entry can be dispatched on hold; a new ordinary dispatch cannot.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-ISS-04: Reserve free stock

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D159
- Role: Warehouse manager
- Preconditions and data: A request for 200 with 80 reserved, then 50 free bags arrive; nothing requisitioned.
- Steps:
  1. Open the request and read the figures beside the line
  2. Try to reserve 51
  3. Reserve 50
  4. Ask for a requisition of the rest
- Expected: Free 50, reserved 80, being bought 0, unclaimed 120. 51 is refused. After reserving, only 70 can be requisitioned.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-ISS-05: Claimed quantities cannot be reserved

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D159
- Role: Procurement officer, warehouse manager
- Preconditions and data: The same request with a submitted requisition for all 120.
- Steps:
  1. As warehouse manager open the request
- Expected: Unclaimed shortage is 0 and there is no reserve box.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-ISS-06: Closing while goods are on the way

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: F060, design/09
- Role: Project manager, warehouse manager
- Preconditions and data: A dispatched issue for an open request.
- Steps:
  1. Close the request
  2. Try to close the site
  3. Reverse the dispatch as another warehouse manager
  4. Close the site
- Expected: The site cannot close while goods are on the way. After the reversal they are free stock and the site can close.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-SRC-01: Confirm a delivery with something missing

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D11, D161
- Role: Site engineer
- Preconditions and data: A dispatched issue of 80 bags of cement.
- Steps:
  1. Open Site receipts and press the waiting delivery
  2. Type 75 accepted, 5 missing and a reason
  3. Confirm
- Expected: The issue is Confirmed, site stock shows 75, the request is Partly delivered and a missing delivery of 5 exists. No price is shown.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-SRC-02: Numbers that do not add up

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/09
- Role: Site engineer
- Preconditions and data: A dispatched issue of 80 bags.
- Steps:
  1. Type 70 accepted and 5 missing
  2. Confirm
  3. Type 75 and 5 without a reason and confirm
- Expected: Both are refused with a message beside the field, and nothing changes.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-SRC-03: Reverse a site receipt

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D10, D162, D163
- Role: Project manager
- Preconditions and data: MT-SRC-01, with no decision yet.
- Steps:
  1. Open the site receipt
  2. Press Reverse and give a reason
- Expected: The receipt is Reversed, the missing delivery Cancelled, the issue Dispatched again and site stock 0.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-TD-01: Authorize a loss and send a replacement

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D11, D166
- Role: Finance manager, storekeeper, warehouse manager
- Preconditions and data: An open missing delivery of 5 bags.
- Steps:
  1. As finance manager open Missing deliveries and authorize the loss
  2. Reserve 5 bags for the request
  3. As storekeeper press Send a replacement and send 5
  4. Dispatch it
- Expected: The loss is shown; only one replacement is allowed, with at most 5 bags.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-TD-02: Found goods return to stock

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D165
- Role: Warehouse manager, finance manager
- Preconditions and data: An open missing delivery for an open request.
- Steps:
  1. Confirm found
  2. As finance manager press Return to stock
- Expected: Warehouse stock rises by the missing quantity and it is reserved for the request again.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-TD-03: A second finance manager reverses a loss

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D52, D167
- Role: Two finance managers, warehouse manager
- Preconditions and data: An authorized loss that was not replaced, authorized while the record was still Open.
- Steps:
  1. As the same finance manager look for Reverse loss
  2. As the other finance manager reverse it
  3. As finance manager look for Return to stock
  4. As warehouse manager confirm the goods as found, then return them to stock as finance manager
- Expected: The first finance manager has no button. After the reversal the record is Open and has no Return to stock button until the warehouse manager confirms. The Days column shows a number only while there is no decision.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-TD-05: Reversing a loss of goods that were found

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D167
- Role: Warehouse manager, two finance managers
- Preconditions and data: A missing delivery that the warehouse manager confirmed as found.
- Steps:
  1. Authorize the loss
  2. As the other finance manager reverse it
- Expected: The record is Found again and can be returned to stock.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-TD-04: A closed site

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D58, F058, F061
- Role: Project manager
- Preconditions and data: A site with goods on site, or a missing delivery without a decision.
- Steps:
  1. Try to close the site
- Expected: Closing is refused and the message says why.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

## Complete flow from site request to payment (not built)

### MT-FLOW-01: Material plan and site request

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: D57, D64, D65
- Role: Site engineer and Project manager
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: Plan, submit, approve. Request against the plan and approve it: 200 bags asked, 80 in stock, 80 reserved and 120 short.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: The feature does not exist yet.

### MT-FLOW-02: Requisition for the shortage

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D19, D26
- Role: Procurement officer
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do MT-FLOW-01, then requisition the 120 short bags and submit
  2. Approve as another user and check the site request
- Expected: A requisition takes the 120 short bags and is approved.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:

### MT-FLOW-03: Quotations and purchase order

- Component: M1 (responsible: the M1 member; one developer for now, D69)
- Rule: D42
- Role: Procurement officer and manager
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: A quotation is chosen and an order is approved and issued.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: The feature does not exist yet.

### MT-FLOW-04: Goods receipt

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: Business rule: only accepted quantity
- Role: Storekeeper
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: Delivered equals accepted plus rejected. Only accepted goods enter stock.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: The feature does not exist yet.

### MT-FLOW-05: Issue to the site and site receipt

- Component: M2 (responsible: the M2 member; one developer for now, D69)
- Rule: D11; design/08
- Role: Storekeeper and Site engineer
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: Stock leaves the warehouse, and material becomes project cost once, at the receipt.
- Actual result:
- Status: Not Tested
- Problems found:
- Retest result:
- Note: Built with M3.4.

### MT-FLOW-06: Use, waste and returns

- Component: M3 (responsible: the M3 member; one developer for now, D69)
- Rule: design/02
- Role: Site engineer
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: Site stock never goes below zero and cost is not added again.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: The feature does not exist yet.

### MT-FLOW-07: Invoice and three-way match

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: design/08
- Role: Finance officer and manager
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: Approval only when order, receipt and invoice match.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: The feature does not exist yet.

### MT-FLOW-08: Payment

- Component: M4 (responsible: the M4 member; one developer for now, D69)
- Rule: Business rules
- Role: Finance officer and manager
- Preconditions and data: All the earlier steps of this section.
- Steps:
  1. Do the step on its screen
  2. Check the figures of each module it touches
- Expected: What is owed goes down. Project cost does not change.
- Actual result:
- Status: Blocked
- Problems found:
- Retest result:
- Note: The feature does not exist yet.
