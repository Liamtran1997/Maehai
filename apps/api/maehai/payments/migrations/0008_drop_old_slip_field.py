from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [("payments", "0007_move_slips_and_first_account")]

    operations = [
        migrations.RemoveField(model_name="payment", name="slip"),
        migrations.AlterField(
            model_name="refund",
            name="owed_satang",
            field=models.PositiveIntegerField(help_text="What was owed when this was recorded"),
        ),
    ]
