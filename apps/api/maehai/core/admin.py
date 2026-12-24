from django.contrib import admin
from django.contrib.auth.models import Group, User

# Staff are managed in the back office, where roles, temporary passwords and the activity log are kept.
admin.site.unregister(User)
admin.site.unregister(Group)
