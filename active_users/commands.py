"""bench commands (server access only):

	bench --site client.example.com service-suspend --amount 45000 --invoice INV-0912 --reason "Unpaid Nov"
	bench --site client.example.com service-suspend --read-only     # people can look but not change anything
	bench --site client.example.com service-resume
	bench --site client.example.com service-status
	bench --site client.example.com service-lock      # hard server lock in site_config (cannot be undone from the browser)
	bench --site client.example.com service-unlock
"""

import json

import click
from frappe.commands import pass_context


def _each(context, fn):
	import frappe

	for site in context.sites:
		frappe.init(site=site)
		frappe.connect()
		try:
			frappe.set_user("Administrator")
			out = fn()
			frappe.db.commit()
			click.echo(f"{site}: {json.dumps(out, default=str)}")
		finally:
			frappe.destroy()


@click.command("service-suspend")
@click.option("--reason", default=None)
@click.option("--message", default=None, help="Text shown to users")
@click.option("--amount", default=None, type=float)
@click.option("--invoice", default=None)
@click.option("--due-date", default=None, help="YYYY-MM-DD")
@click.option("--read-only", is_flag=True, default=False, help="Let people sign in and look, but not change anything")
@pass_context
def service_suspend(context, reason=None, message=None, amount=None, invoice=None, due_date=None, read_only=False):
	"Suspend access for everyone except Administrator and allowed users (--read-only: look but not change)"
	from active_users import service as guard

	_each(context, lambda: guard.suspend(reason=reason, message=message, amount=amount, invoice=invoice, due_date=due_date, by="bench", mode="Read Only" if read_only else "Block Access"))


@click.command("service-resume")
@pass_context
def service_resume(context):
	"Restore access for all users"
	from active_users import service as guard

	_each(context, lambda: guard.resume(by="bench"))


@click.command("service-status")
@pass_context
def service_status(context):
	"Show suspension status"
	from active_users import service as guard

	_each(context, guard.status)


def _set_lock(context, value):
	from frappe.installer import update_site_config

	for site in context.sites:
		import frappe

		frappe.init(site=site)
		try:
			update_site_config("service_suspended", value)
			frappe.connect()
			frappe.clear_cache()
			click.echo(f"{site}: server lock {'ON' if value else 'OFF'}")
		finally:
			frappe.destroy()


@click.command("service-lock")
@pass_context
def service_lock(context):
	"Hard lock via site_config.json (cannot be undone from the browser)"
	_set_lock(context, 1)


@click.command("service-unlock")
@pass_context
def service_unlock(context):
	"Remove the hard lock"
	_set_lock(context, 0)


commands = [service_suspend, service_resume, service_status, service_lock, service_unlock]
