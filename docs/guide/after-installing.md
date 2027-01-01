# After installing

This page is for someone who has just installed an archive from a template. The archive is running, but it is empty and nobody has an account yet. These steps take you from there to an archive people can use.

## Before you start

You need the terminal and the [AWS CLI](https://aws.amazon.com/cli/) you installed with, signed in to the same AWS account. The commands work in the Terminal app on a Mac and in bash on Linux.

Copy this block, put your own values between the quotes, and run it. The stack name and the Region are the ones you gave the install, such as `research-archive-prod` and `us-east-1`. The email address is your own.

```bash
stack="<the stack's name>"
export AWS_REGION="<the Region>"
export AWS_DEFAULT_REGION="$AWS_REGION"
email="<your email address>"
export AWS_PAGER=""
```

The other commands on this page use these values. If you open a new terminal window later, run this block again first.

## 1. Open the site

This prints the site's address, such as `d1234abcd.cloudfront.net`:

```bash
aws cloudformation describe-stacks --stack-name "$stack" \
    --query "Stacks[0].Outputs[?OutputKey=='SiteDomain'].OutputValue" --output text
```

Open it in your browser with `https://` in front. You should see your archive's name and introduction, and no datasets. Keep the address: people need it from you, because the invitation emails don't include it.

## 2. Confirm the alert email

The address you gave as `AlertEmail` has an email from AWS, with the subject "AWS Notification - Subscription Confirmation". Open it and press **Confirm subscription**. Until then, nobody hears when something in the archive fails. Warnings about the budget come without confirming. If you can't find the email, look in the spam folder.

## 3. Make the first admin and sign in

The first admin is you. An admin gives other people their accounts and roles, so the archive needs one before anyone can add data.

1. Find where the archive keeps its accounts, and where it sends news for admins. This should print two lines with a value in each. The steps after it do nothing while one is missing. If one is empty or you see an error, check the values in the first block and that you are signed in to AWS.

   ```bash
   pool="$(aws cloudformation list-stack-resources --stack-name "$stack" \
       --query "StackResourceSummaries[?ResourceType=='AWS::Cognito::UserPool'].PhysicalResourceId" --output text)" || pool=""
   admins="$(aws cloudformation list-stack-resources --stack-name "$stack" \
       --query "StackResourceSummaries[?ResourceType=='AWS::SNS::Topic' && contains(LogicalResourceId, 'AccessAdmins')].PhysicalResourceId" --output text)" || admins=""
   echo "accounts: $pool"
   echo "admins: $admins"
   ```

2. Make your account. It prints the new account's details, and AWS emails you a temporary password, which works for seven days.

   ```bash
   if [ -n "$pool" ] && [ -n "$admins" ]; then
     aws cognito-idp admin-create-user --user-pool-id "$pool" --username "$email" \
         --user-attributes Name=email,Value="$email" Name=email_verified,Value=true \
         --desired-delivery-mediums EMAIL
   else
     echo "Nothing was done. Run the lookup in step 1 again."
   fi
   ```

3. Give yourself all three roles: admin, curator (who reviews data) and contributor (who submits it). These print nothing when they work.

   ```bash
   if [ -n "$pool" ] && [ -n "$admins" ]; then
     aws cognito-idp admin-add-user-to-group --user-pool-id "$pool" --username "$email" --group-name admin
     aws cognito-idp admin-add-user-to-group --user-pool-id "$pool" --username "$email" --group-name curator
     aws cognito-idp admin-add-user-to-group --user-pool-id "$pool" --username "$email" --group-name contributor
   else
     echo "Nothing was done. Run the lookup in step 1 again."
   fi
   ```

4. Ask for an email when someone requests access to a restricted dataset. AWS sends you another email with a link to confirm.

   ```bash
   if [ -n "$pool" ] && [ -n "$admins" ]; then
     aws sns subscribe --topic-arn "$admins" --protocol email --notification-endpoint "$email"
   else
     echo "Nothing was done. Run the lookup in step 1 again."
   fi
   ```

5. On the site, press **Sign in**. Give your email address and the temporary password, then choose a password of your own. **Submissions**, **Review** and **Settings** are now in the menu.

## 4. Subscribe the curators, yourself included

A curator can review data as soon as they have the role, but gets no email when something is waiting until you subscribe them here. Do it for yourself now, and for each other curator once you have invited them, as step 5 says.

1. Put the curator's email address in the first line, and run the block. It looks up their account, and should print three lines with a value in each.

   ```bash
   email="<the curator's email address>"
   pool="$(aws cloudformation list-stack-resources --stack-name "$stack" \
       --query "StackResourceSummaries[?ResourceType=='AWS::Cognito::UserPool'].PhysicalResourceId" --output text)" || pool=""
   topic="$(aws cloudformation describe-stacks --stack-name "$stack" \
       --query "Stacks[0].Outputs[?OutputKey=='CuratorTopic'].OutputValue" --output text)" || topic=""
   user="$(aws cognito-idp admin-get-user --user-pool-id "$pool" --username "$email" \
       --query "UserAttributes[?Name=='sub'].Value" --output text)" || user=""
   echo "accounts: $pool"
   echo "curators: $topic"
   echo "person: $user"
   ```

2. Subscribe them. It does nothing if a value is missing.

   ```bash
   if [ -n "$pool" ] && [ -n "$topic" ] && [ -n "$user" ]; then
     aws sns subscribe --topic-arn "$topic" --protocol email --notification-endpoint "$email" \
         --attributes "FilterPolicy='{\"audience\": [\"$user\", \"all\"]}'"
   else
     echo "Nobody was subscribed. Check the email address and the values in the first block, then run the lookup again."
   fi
   ```

The curator gets an email from AWS with a link, and hears about waiting submissions once they press it.

## 5. Invite people

On the site, open **Settings**, then **People**, and press **Invite someone**. Choose their roles there. They get an email with a temporary password, so send them the site's address yourself.

[Using the archive](using-the-archive.md) shows what readers, contributors, curators and admins can do on the site. [For your archive's users](for-your-users.md) has a welcome text to send to contributors.

## Good to know

**Anyone can make an account.** The site's sign-in page has **Create an account**. An account made there has no role. It can download datasets marked `limited` and ask for `restricted` ones, but it can't submit, review or change anything until you give it a role. Anyone can read the site and download public data without an account.

**What you can change later.** Run the install again with new values to change the archive's name, introduction, contact address, alert address or budget. The logo, the small icon in the browser's tab and the colour can't be changed in an archive installed this way.

**What it costs.** AWS bills you for storage, for what people download, and a few fixed things. The largest fixed one is a firewall, about $12 a month even when nobody visits. [Running cost](running-cost.md) lists everything.

**The budget is only a warning.** AWS emails the alert address when 80% of the budget is spent in a month, and again at 100%. Nothing is switched off. It counts everything in your AWS account, not only the archive, so set it higher if the account runs other things.
