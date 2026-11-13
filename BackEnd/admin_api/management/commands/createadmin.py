from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from admin_api.models import Trainer


class Command(BaseCommand):
    help = "Create an admin (superuser) account for the TrainerOS admin console."

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("email")
        parser.add_argument("--password", default=None)
        parser.add_argument("--full-name", default="")

    def handle(self, *args, **options):
        username = str(options["username"]).strip()
        email = str(options["email"]).strip()
        password = options.get("password") or input("Password: ")
        full_name = str(options.get("full_name") or "").strip()

        if not username or not email:
            raise CommandError("Username and email are required.")
        if Trainer.objects.filter(username__iexact=username).exists():
            raise CommandError(f"User '{username}' already exists.")
        if Trainer.objects.filter(email__iexact=email).exists():
            raise CommandError(f"Email '{email}' is already in use.")

        with transaction.atomic():
            Trainer.objects.create(
                username=username,
                email=email,
                password=make_password(password),
                full_name=full_name,
                is_active=True,
                is_staff=True,
                is_superuser=True,
                date_joined=timezone.now(),
                created_at=timezone.now(),
            )

        self.stdout.write(self.style.SUCCESS(f"Admin '{username}' created."))
